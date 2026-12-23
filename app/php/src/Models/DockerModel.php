<?php

declare(strict_types=1);

namespace App\Models;

use App\Exceptions\DockerException;
use InvalidArgumentException;
use RuntimeException;

class DockerModel extends BaseModel
{
    public const SERVICE_ACTIONS = [
        'system' => [
            'Version',
            'Info',
            'Ping',
        ],
        'images' => [
            'ListImages',
            'PullImage',
            'InspectImage',
            'RemoveImage',
        ],
        'containers' => [
            'ListContainers',
            'CreateContainer',
            'InspectContainer',
            'StartContainer',
            'StopContainer',
            'RestartContainer',
            'RemoveContainer',
            'Logs',
        ],
        'networks' => [
            'ListNetworks',
            'CreateNetwork',
            'InspectNetwork',
            'RemoveNetwork',
        ],
        'volumes' => [
            'ListVolumes',
            'CreateVolume',
            'InspectVolume',
            'RemoveVolume',
        ],
    ];

    private const REMOVED_CONTAINER_TTL_SECONDS = 3600;
    private const MAX_ITEMS_PER_BUCKET = 500;
    private const MAX_LOG_LINES = 200;
    private const MAX_BODY_BYTES = 262144;

    private string $storageDir;
    private string $stateFile;
    private string $lockFile;

    public function __construct()
    {
        parent::__construct();

        $dir = method_exists($this, 'storage')
            ? (string) $this->storage('docker')
            : dirname(__DIR__, 2) . '/storage/docker';

        $this->ensureDir($dir);
        $this->storageDir = rtrim($dir, '/');
        $this->stateFile  = $this->storageDir . '/state.json';
        $this->lockFile   = $this->stateFile . '.lock';
    }

    public function hasService(string $service): bool
    {
        return isset(self::SERVICE_ACTIONS[$service]);
    }

    public function supportedActions(string $service): array
    {
        return self::SERVICE_ACTIONS[$service] ?? [];
    }

    public function isReadOnly(string $action): bool
    {
        return (bool) preg_match('/^(Version|Info|Ping|List|Inspect|Logs)/', $action);
    }

    public function dispatch(string $service, string $action, array $params): array
    {
        if (!$this->hasService($service)) {
            throw new DockerException('INVALID_SERVICE', "Unknown Docker service '{$service}'.", 400);
        }
        if (!in_array($action, self::SERVICE_ACTIONS[$service], true)) {
            throw new DockerException('INVALID_ACTION', "Unsupported action '{$action}' for '{$service}'.", 400);
        }

        $lock = fopen($this->lockFile, 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            throw new RuntimeException('Could not acquire Docker state lock.');
        }

        try {
            $state = $this->loadState();
            $dirty = false;

            $payload = match ($service) {
                'system'     => $this->simulateSystem($action, $state),
                'images'     => $this->simulateImages($action, $params, $state, $dirty),
                'containers' => $this->simulateContainers($action, $params, $state, $dirty),
                'networks'   => $this->simulateNetworks($action, $params, $state, $dirty),
                'volumes'    => $this->simulateVolumes($action, $params, $state, $dirty),
            };

            if ($dirty || !$this->isReadOnly($action)) {
                $this->saveState($state);
            }

            return $payload;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    // -------------------------------------------------------------------------
    // System
    // -------------------------------------------------------------------------
    private function simulateSystem(string $action, array $state): array
    {
        return match ($action) {
            'Ping' => ['status' => 'OK', 'ApiVersion' => '1.47'],
            'Version' => [
                'Version'       => '27.4.0-sim',
                'ApiVersion'    => '1.47',
                'GoVersion'     => 'go1.23.4',
                'Os'            => 'linux',
                'Arch'          => 'amd64',
                'KernelVersion' => PHP_OS_RELEASE ?? php_uname('r'),
            ],
            'Info' => [
                'Name'              => 'docker-sim',
                'Containers'        => count($state['containers'] ?? []),
                'Images'            => count($state['images'] ?? []),
                'Networks'          => count($state['networks'] ?? []),
                'Volumes'           => count($state['volumes'] ?? []),
                'ServerVersion'     => '27.4.0-sim',
                'OperatingSystem'   => 'Ubuntu 24.04.5 LTS (simulated)',
            ],
        };
    }

    // -------------------------------------------------------------------------
    // Images
    // -------------------------------------------------------------------------
    private function simulateImages(string $action, array $params, array &$state, bool &$dirty): array
    {
        $images = &$state['images'];
        if (!is_array($images)) {
            $images = [];
        }

        return match ($action) {
            'ListImages' => ['images' => array_values($images)],
            'PullImage' => (function () use ($params, &$images): array {
                $repo = $this->slug($this->requireScalar($params, ['fromImage', 'image', 'repo'], 'image'));
                $tag  = $this->slug($this->scalarParam($params, ['tag'], 'latest'));
                $ref  = "{$repo}:{$tag}";
                $id   = 'sha256:' . hash('sha256', $ref);
                $img  = [
                    'Id'          => $id,
                    'RepoTags'    => [$ref],
                    'Created'     => gmdate('c'),
                    'Size'        => 48200000,
                    'Architecture'=> 'amd64',
                ];
                $images[$ref] = $img;
                $this->capAssoc($images);
                return $img;
            })(),
            'InspectImage' => (function () use ($params, $images): array {
                $ref = $this->imageRef($params);
                if (!isset($images[$ref])) {
                    throw new DockerException('NO_SUCH_IMAGE', "No such image: {$ref}", 404);
                }
                return $images[$ref];
            })(),
            'RemoveImage' => (function () use ($params, $state, &$images): array {
                $ref = $this->imageRef($params);
                if (!isset($images[$ref])) {
                    throw new DockerException('NO_SUCH_IMAGE', "No such image: {$ref}", 404);
                }
                foreach ($state['containers'] ?? [] as $c) {
                    if (($c['Image'] ?? '') === $ref && ($c['State']['Status'] ?? '') !== 'removed') {
                        throw new DockerException('CONFLICT', "Image '{$ref}' is in use by container {$c['Id']}.", 409);
                    }
                }
                unset($images[$ref]);
                return ['Untagged' => $ref];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Containers
    // -------------------------------------------------------------------------
    private function simulateContainers(string $action, array $params, array &$state, bool &$dirty): array
    {
        $containers = &$state['containers'];
        if (!is_array($containers)) {
            $containers = [];
        }
        $now = time();

        return match ($action) {
            'ListContainers' => (function () use (&$containers, &$dirty, $params, $now): array {
                $all = (bool) ($params['all'] ?? false);
                $items = [];
                foreach ($containers as $id => $c) {
                    $status = $c['State']['Status'] ?? 'created';
                    if ($status === 'removed' && isset($c['RemovedAt'])) {
                        $remAt = strtotime((string) $c['RemovedAt']);
                        if ($remAt !== false && ($now - $remAt) >= self::REMOVED_CONTAINER_TTL_SECONDS) {
                            unset($containers[$id]);
                            $dirty = true;
                            continue;
                        }
                    }
                    if (!$all && in_array($status, ['exited', 'dead', 'removed'], true)) {
                        continue;
                    }
                    $items[] = $c;
                }
                return ['containers' => $items];
            })(),
            'CreateContainer' => (function () use ($params, $state, &$containers): array {
                $image = $this->imageRef($params);
                if (!isset($state['images'][$image])) {
                    throw new DockerException('NO_SUCH_IMAGE', "Image '{$image}' not found locally; pull first.", 404);
                }
                $name = $this->slug($this->scalarParam($params, ['name'], 'ctr_' . bin2hex(random_bytes(4))));
                $id   = bin2hex(random_bytes(16));
                $cmd  = $params['Cmd'] ?? $params['cmd'] ?? ['/bin/sh'];
                $ctr  = [
                    'Id'      => $id,
                    'Name'    => '/' . $name,
                    'Image'   => $image,
                    'Cmd'     => is_array($cmd) ? array_values(array_map('strval', $cmd)) : [(string) $cmd],
                    'Created' => gmdate('c'),
                    'State'   => ['Status' => 'created', 'Running' => false, 'ExitCode' => 0],
                    'Logs'    => ['Container created'],
                ];
                $containers[$id] = $ctr;
                $this->capAssoc($containers);
                return ['Id' => $id, 'Name' => $ctr['Name'], 'Warnings' => []];
            })(),
            'InspectContainer' => $this->requireContainer($containers, $params),
            'StartContainer' => (function () use ($params, &$containers): array {
                $id = $this->containerId($params);
                $ctr = $this->requireContainer($containers, ['id' => $id]);
                if (($ctr['State']['Status'] ?? '') === 'removed') {
                    throw new DockerException('CONFLICT', "Container '{$id}' is marked for removal.", 409);
                }
                $containers[$id]['State'] = ['Status' => 'running', 'Running' => true, 'ExitCode' => 0, 'StartedAt' => gmdate('c')];
                $this->appendLog($containers[$id], 'Container started');
                return ['Id' => $id, 'State' => $containers[$id]['State']];
            })(),
            'StopContainer' => (function () use ($params, &$containers): array {
                $id = $this->containerId($params);
                $ctr = $this->requireContainer($containers, ['id' => $id]);
                if (($ctr['State']['Status'] ?? '') === 'removed') {
                    throw new DockerException('CONFLICT', "Container '{$id}' is marked for removal.", 409);
                }
                $containers[$id]['State'] = ['Status' => 'exited', 'Running' => false, 'ExitCode' => 0, 'FinishedAt' => gmdate('c')];
                $this->appendLog($containers[$id], 'Container stopped');
                return ['Id' => $id, 'State' => $containers[$id]['State']];
            })(),
            'RestartContainer' => (function () use ($params, &$containers): array {
                $id = $this->containerId($params);
                $ctr = $this->requireContainer($containers, ['id' => $id]);
                if (($ctr['State']['Status'] ?? '') === 'removed') {
                    throw new DockerException('CONFLICT', "Container '{$id}' is marked for removal.", 409);
                }
                $containers[$id]['State'] = ['Status' => 'running', 'Running' => true, 'ExitCode' => 0, 'StartedAt' => gmdate('c')];
                $this->appendLog($containers[$id], 'Container restarted');
                return ['Id' => $id, 'State' => $containers[$id]['State']];
            })(),
            'RemoveContainer' => (function () use ($params, &$containers): array {
                $id = $this->containerId($params);
                $ctr = $this->requireContainer($containers, ['id' => $id]);
                $force = (bool) ($params['force'] ?? false);
                if (($ctr['State']['Running'] ?? false) === true && !$force) {
                    throw new DockerException('CONFLICT', "Container '{$id}' is running; stop it or pass force=true.", 409);
                }
                if (($ctr['State']['Status'] ?? '') !== 'removed') {
                    $containers[$id]['State'] = ['Status' => 'removed', 'Running' => false, 'ExitCode' => 0];
                    $containers[$id]['RemovedAt'] = gmdate('c');
                }
                return ['Id' => $id, 'Removed' => true];
            })(),
            'Logs' => (function () use ($params, $containers): array {
                $ctr = $this->requireContainer($containers, $params);
                $tail = max(1, min(self::MAX_LOG_LINES, (int) ($params['tail'] ?? 50)));
                $lines = array_slice($ctr['Logs'] ?? [], -$tail);
                return ['Id' => $ctr['Id'], 'lines' => $lines];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Networks
    // -------------------------------------------------------------------------
    private function simulateNetworks(string $action, array $params, array &$state, bool &$dirty): array
    {
        $networks = &$state['networks'];
        if (!is_array($networks)) {
            $networks = [];
        }

        return match ($action) {
            'ListNetworks' => ['networks' => array_values($networks)],
            'CreateNetwork' => (function () use ($params, &$networks): array {
                $name = $this->slug($this->requireScalar($params, ['Name', 'name'], 'name'));
                if (isset($networks[$name])) {
                    throw new DockerException('CONFLICT', "Network '{$name}' already exists.", 409);
                }
                $net = [
                    'Id'      => bin2hex(random_bytes(16)),
                    'Name'    => $name,
                    'Driver'  => $this->scalarParam($params, ['Driver', 'driver'], 'bridge'),
                    'Subnet'  => $this->scalarParam($params, ['Subnet', 'subnet'], '172.28.0.0/16'),
                    'Created' => gmdate('c'),
                ];
                $networks[$name] = $net;
                $this->capAssoc($networks);
                return $net;
            })(),
            'InspectNetwork' => (function () use ($params, $networks): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'id'], 'name'));
                if (!isset($networks[$name])) {
                    throw new DockerException('NO_SUCH_NETWORK', "Network '{$name}' not found.", 404);
                }
                return $networks[$name];
            })(),
            'RemoveNetwork' => (function () use ($params, &$networks): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'id'], 'name'));
                if (!isset($networks[$name])) {
                    throw new DockerException('NO_SUCH_NETWORK', "Network '{$name}' not found.", 404);
                }
                if (in_array($name, ['bridge', 'host', 'none'], true)) {
                    throw new DockerException('FORBIDDEN', "Cannot remove built-in network '{$name}'.", 403);
                }
                unset($networks[$name]);
                return ['Removed' => true, 'Name' => $name];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Volumes
    // -------------------------------------------------------------------------
    private function simulateVolumes(string $action, array $params, array &$state, bool &$dirty): array
    {
        $volumes = &$state['volumes'];
        if (!is_array($volumes)) {
            $volumes = [];
        }

        return match ($action) {
            'ListVolumes' => ['Volumes' => array_values($volumes)],
            'CreateVolume' => (function () use ($params, &$volumes): array {
                $name = $this->slug($this->requireScalar($params, ['Name', 'name'], 'name'));
                $vol = [
                    'Name'       => $name,
                    'Driver'     => $this->scalarParam($params, ['Driver', 'driver'], 'local'),
                    'Mountpoint' => '/var/lib/docker/volumes/' . $name . '/_data',
                    'CreatedAt'  => gmdate('c'),
                ];
                $volumes[$name] = $vol;
                $this->capAssoc($volumes);
                return $vol;
            })(),
            'InspectVolume' => (function () use ($params, $volumes): array {
                $name = $this->slug($this->requireScalar($params, ['name'], 'name'));
                if (!isset($volumes[$name])) {
                    throw new DockerException('NO_SUCH_VOLUME', "Volume '{$name}' not found.", 404);
                }
                return $volumes[$name];
            })(),
            'RemoveVolume' => (function () use ($params, &$volumes): array {
                $name = $this->slug($this->requireScalar($params, ['name'], 'name'));
                if (!isset($volumes[$name])) {
                    throw new DockerException('NO_SUCH_VOLUME', "Volume '{$name}' not found.", 404);
                }
                unset($volumes[$name]);
                return ['Removed' => true, 'Name' => $name];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------
    private function imageRef(array $params): string
    {
        $raw = $this->requireScalar($params, ['image', 'Image', 'name'], 'image');
        if (str_contains($raw, ':')) {
            [$repo, $tag] = explode(':', $raw, 2);
            return $this->slug($repo) . ':' . $this->slug($tag);
        }
        return $this->slug($raw) . ':latest';
    }

    private function containerId(array $params): string
    {
        $id = strtolower(trim($this->requireScalar($params, ['id', 'Id', 'container'], 'id')));
        if (preg_match('/^[a-f0-9]{6,64}$/', $id) !== 1) {
            throw new DockerException('INVALID_ID', 'Invalid container ID.', 400);
        }
        return $id;
    }

    private function requireContainer(array $containers, array $params): array
    {
        $id = $this->containerId($params);
        if (!isset($containers[$id])) {
            throw new DockerException('NO_SUCH_CONTAINER', "No such container: {$id}", 404);
        }
        return $containers[$id];
    }

    private function appendLog(array &$ctr, string $line): void
    {
        $line = $this->boundedText($line);
        $ctr['Logs'][] = gmdate('c') . ' ' . $line;
        if (count($ctr['Logs']) > self::MAX_LOG_LINES) {
            $ctr['Logs'] = array_slice($ctr['Logs'], -self::MAX_LOG_LINES);
        }
    }

    private function slug(string $value): string
    {
        $clean = strtolower(trim($value));
        if (preg_match('/^[a-z0-9][a-z0-9._\/-]{0,127}$/', $clean) !== 1 || str_contains($clean, '..')) {
            throw new DockerException('INVALID_NAME', "Invalid Docker identifier '{$value}'.", 400);
        }
        return $clean;
    }

    private function boundedText(string $text): string
    {
        if (strlen($text) > self::MAX_BODY_BYTES) {
            throw new DockerException('PAYLOAD_TOO_LARGE', 'Payload exceeds maximum size.', 413);
        }
        return $text;
    }

    private function requireScalar(array $params, array $keys, string $label): string
    {
        $val = $this->scalarParam($params, $keys, '');
        if ($val === '') {
            throw new DockerException('MISSING_PARAMETER', "{$label} is required.", 400);
        }
        return $val;
    }

    private function scalarParam(array $params, array $keys, string $default): string
    {
        foreach ($keys as $key) {
            if (!array_key_exists($key, $params) || $params[$key] === null) {
                continue;
            }
            if (!is_scalar($params[$key])) {
                throw new InvalidArgumentException("Parameter '{$key}' must be a scalar.");
            }
            $val = trim((string) $params[$key]);
            if ($val !== '') {
                return $val;
            }
        }
        return $default;
    }

    private function capAssoc(array &$items): void
    {
        if (count($items) > self::MAX_ITEMS_PER_BUCKET) {
            $items = array_slice($items, -self::MAX_ITEMS_PER_BUCKET, null, true);
        }
    }

    private function loadState(): array
    {
        $default = [
            'images'     => [],
            'containers' => [],
            'networks'   => [
                'bridge' => ['Id' => 'bridge-default', 'Name' => 'bridge', 'Driver' => 'bridge', 'Subnet' => '172.17.0.0/16'],
                'host'   => ['Id' => 'host-default', 'Name' => 'host', 'Driver' => 'host', 'Subnet' => 'host'],
                'none'   => ['Id' => 'none-default', 'Name' => 'none', 'Driver' => 'null', 'Subnet' => 'none'],
            ],
            'volumes'    => [],
        ];
        if (!is_file($this->stateFile)) {
            return $default;
        }
        $decoded = json_decode((string) file_get_contents($this->stateFile), true);
        return is_array($decoded) ? array_replace_recursive($default, $decoded) : $default;
    }

    private function saveState(array $state): void
    {
        $tmp  = $this->stateFile . '.tmp.' . bin2hex(random_bytes(4));
        $json = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $fh   = fopen($tmp, 'wb');
        if ($fh === false) {
            throw new RuntimeException('Failed to open temp Docker state file.');
        }
        try {
            if (fwrite($fh, $json . PHP_EOL) === false) {
                throw new RuntimeException('Failed to write Docker state.');
            }
            fflush($fh);
            if (function_exists('fsync')) {
                @fsync($fh);
            }
        } finally {
            fclose($fh);
        }
        if (!rename($tmp, $this->stateFile)) {
            @unlink($tmp);
            throw new RuntimeException('Failed to persist Docker state.');
        }
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Cannot create storage dir: {$dir}");
        }
    }
}
