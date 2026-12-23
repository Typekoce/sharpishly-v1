<?php

declare(strict_types=1);

namespace App\Models;

use App\Exceptions\GcpException;
use InvalidArgumentException;
use RuntimeException;

class GcpModel extends BaseModel
{
    public const SERVICE_ACTIONS = [
        'compute' => [
            'ListZones',
            'ListInstances',
            'GetInstance',
            'InsertInstance',
            'StartInstance',
            'StopInstance',
            'DeleteInstance',
        ],
        'storage' => [
            'ListBuckets',
            'CreateBucket',
            'DeleteBucket',
            'GetBucket',
            'InsertObject',
            'GetObject',
            'ListObjects',
            'DeleteObject',
        ],
        'functions' => [
            'ListFunctions',
            'CreateFunction',
            'GetFunction',
            'CallFunction',
            'DeleteFunction',
        ],
        'pubsub' => [
            'CreateTopic',
            'ListTopics',
            'DeleteTopic',
            'CreateSubscription',
            'Publish',
            'Pull',
            'Acknowledge',
        ],
        'iam' => [
            'GetProjectPolicy',
            'ListServiceAccounts',
            'CreateServiceAccount',
            'DeleteServiceAccount',
        ],
        'run' => [
            'ListServices',
            'DeployService',
            'GetService',
            'DeleteService',
        ],
    ];

    private const DELETED_INSTANCE_TTL_SECONDS = 3600;
    private const MAX_ITEMS_PER_BUCKET = 500;
    private const MAX_BODY_BYTES = 262144;

    private string $storageDir;
    private string $stateFile;
    private string $lockFile;

    public function __construct()
    {
        parent::__construct();

        $dir = method_exists($this, 'storage')
            ? (string) $this->storage('gcp')
            : dirname(__DIR__, 2) . '/storage/gcp';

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
        if ($action === 'Pull') {
            return false;
        }
        return (bool) preg_match('/^(List|Get)/', $action);
    }

    public function dispatch(string $service, string $action, array $params): array
    {
        if (!$this->hasService($service)) {
            throw new GcpException('INVALID_SERVICE', "Unknown GCP service '{$service}'.", 400);
        }
        if (!in_array($action, self::SERVICE_ACTIONS[$service], true)) {
            throw new GcpException('INVALID_ACTION', "Unsupported action '{$action}' for '{$service}'.", 400);
        }

        $lock = fopen($this->lockFile, 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            throw new RuntimeException('Could not acquire GCP state lock.');
        }

        $pendingBucketDirs = [];

        try {
            $state = $this->loadState();
            $dirty = false;

            $payload = match ($service) {
                'compute'   => $this->simulateCompute($action, $params, $state, $dirty),
                'storage'   => $this->simulateStorage($action, $params, $state, $dirty, $pendingBucketDirs),
                'functions' => $this->simulateFunctions($action, $params, $state, $dirty),
                'pubsub'    => $this->simulatePubsub($action, $params, $state, $dirty),
                'iam'       => $this->simulateIam($action, $params, $state, $dirty),
                'run'       => $this->simulateRun($action, $params, $state, $dirty),
            };

            if ($dirty || !$this->isReadOnly($action)) {
                $this->saveState($state);
            }

            foreach ($pendingBucketDirs as $dir) {
                $this->removeDir($dir);
            }

            return $payload;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    // -------------------------------------------------------------------------
    // Compute Engine
    // -------------------------------------------------------------------------
    private function simulateCompute(string $action, array $params, array &$state, bool &$dirty): array
    {
        $project = $this->slug($this->scalarParam($params, ['project'], 'sharpishly-dev'));
        $zone = $this->slug($this->scalarParam($params, ['zone'], 'europe-west2-a'));
        $instances = &$state['compute'][$project][$zone];
        if (!is_array($instances)) {
            $instances = [];
        }
        $now = time();

        return match ($action) {
            'ListZones' => [
                'items' => [
                    ['name' => 'europe-west2-a', 'region' => 'europe-west2', 'status' => 'UP'],
                    ['name' => 'europe-west2-b', 'region' => 'europe-west2', 'status' => 'UP'],
                ],
            ],
            'ListInstances' => (function () use (&$instances, &$dirty, $now, $project, $zone): array {
                $items = [];
                foreach ($instances as $name => $inst) {
                    if (($inst['status'] ?? '') === 'TERMINATED' && isset($inst['deletedAt'])) {
                        $delAt = strtotime((string) $inst['deletedAt']);
                        if ($delAt !== false && ($now - $delAt) >= self::DELETED_INSTANCE_TTL_SECONDS) {
                            unset($instances[$name]);
                            $dirty = true;
                            continue;
                        }
                    }
                    $items[] = $inst;
                }
                return ['project' => $project, 'zone' => $zone, 'items' => $items];
            })(),
            'GetInstance' => (function () use ($params, $instances, $zone): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'instance'], 'name'));
                if (!isset($instances[$name])) {
                    throw new GcpException('NOT_FOUND', "Instance '{$name}' not found in {$zone}.", 404);
                }
                return $instances[$name];
            })(),
            'InsertInstance' => (function () use ($params, &$instances, $project, $zone): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'instance'], 'name'));
                if (isset($instances[$name])) {
                    throw new GcpException('ALREADY_EXISTS', "Instance '{$name}' already exists.", 409);
                }
                $inst = [
                    'id'                => (string) random_int(1000000000, 9999999999),
                    'name'              => $name,
                    'project'           => $project,
                    'zone'              => $zone,
                    'machineType'       => $this->scalarParam($params, ['machineType', 'machine_type'], 'e2-micro'),
                    'status'            => 'RUNNING',
                    'creationTimestamp' => gmdate('c'),
                ];
                $instances[$name] = $inst;
                $this->capAssoc($instances);
                return $inst;
            })(),
            'StartInstance' => $this->transitionCompute($params, $instances, 'RUNNING', true),
            'StopInstance'  => $this->transitionCompute($params, $instances, 'STOPPED', true),
            'DeleteInstance' => (function () use ($params, &$instances): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'instance'], 'name'));
                if (!isset($instances[$name])) {
                    throw new GcpException('NOT_FOUND', "Instance '{$name}' not found.", 404);
                }
                if (($instances[$name]['status'] ?? '') !== 'TERMINATED') {
                    $instances[$name]['status'] = 'TERMINATED';
                    $instances[$name]['deletedAt'] = gmdate('c');
                }
                return ['name' => $name, 'status' => 'TERMINATED'];
            })(),
        };
    }

    private function transitionCompute(array $params, array &$instances, string $target, bool $rejectTerminated): array
    {
        $name = $this->slug($this->requireScalar($params, ['name', 'instance'], 'name'));
        if (!isset($instances[$name])) {
            throw new GcpException('NOT_FOUND', "Instance '{$name}' not found.", 404);
        }
        $current = $instances[$name]['status'] ?? '';
        if ($rejectTerminated && $current === 'TERMINATED') {
            throw new GcpException('FAILED_PRECONDITION', "Instance '{$name}' is terminated.", 400);
        }
        $instances[$name]['status'] = $target;
        $instances[$name]['updatedAt'] = gmdate('c');
        return ['name' => $name, 'status' => $target];
    }

    // -------------------------------------------------------------------------
    // Cloud Storage (Buckets & Objects)
    // -------------------------------------------------------------------------
    private function simulateStorage(
        string $action,
        array $params,
        array &$state,
        bool &$dirty,
        array &$pendingBucketDirs
    ): array {
        $buckets = &$state['storage']['buckets'];
        if (!is_array($buckets)) {
            $buckets = [];
        }

        return match ($action) {
            'ListBuckets' => ['items' => array_values($buckets)],
            'CreateBucket' => (function () use ($params, &$buckets): array {
                $name = $this->validateBucketName($this->requireScalar($params, ['bucket', 'name'], 'bucket'));
                if (isset($buckets[$name])) {
                    throw new GcpException('ALREADY_EXISTS', "Bucket '{$name}' already exists.", 409);
                }
                $bucket = [
                    'name'         => $name,
                    'location'     => $this->scalarParam($params, ['location'], 'EUROPE-WEST2'),
                    'timeCreated'  => gmdate('c'),
                    'objects'      => [],
                ];
                $buckets[$name] = $bucket;
                $this->capAssoc($buckets);
                return ['name' => $name, 'location' => $bucket['location']];
            })(),
            'GetBucket' => (function () use ($params, $buckets): array {
                $name = $this->validateBucketName($this->requireScalar($params, ['bucket', 'name'], 'bucket'));
                if (!isset($buckets[$name])) {
                    throw new GcpException('NOT_FOUND', "Bucket '{$name}' not found.", 404);
                }
                $b = $buckets[$name];
                unset($b['objects']);
                return $b;
            })(),
            'DeleteBucket' => (function () use ($params, &$buckets, &$pendingBucketDirs): array {
                $name = $this->validateBucketName($this->requireScalar($params, ['bucket', 'name'], 'bucket'));
                if (!isset($buckets[$name])) {
                    throw new GcpException('NOT_FOUND', "Bucket '{$name}' not found.", 404);
                }
                if (!empty($buckets[$name]['objects'])) {
                    throw new GcpException('FAILED_PRECONDITION', "Bucket '{$name}' is not empty.", 409);
                }
                unset($buckets[$name]);
                $pendingBucketDirs[] = $this->bucketDir($name);
                return ['deleted' => true, 'bucket' => $name];
            })(),
            'InsertObject' => (function () use ($params, &$buckets): array {
                $bucket = $this->validateBucketName($this->requireScalar($params, ['bucket'], 'bucket'));
                if (!isset($buckets[$bucket])) {
                    throw new GcpException('NOT_FOUND', "Bucket '{$bucket}' not found.", 404);
                }
                $name = $this->requireScalar($params, ['name', 'object'], 'name');
                $rawBody = $params['body'] ?? $params['data'] ?? '';
                $content = is_scalar($rawBody) ? (string) $rawBody : json_encode($rawBody, JSON_THROW_ON_ERROR);
                $this->boundedText($content);
                $blobKey = sha1($name);
                $blobPath = $this->blobPath($bucket, $blobKey);
                $this->ensureDir(dirname($blobPath));
                file_put_contents($blobPath, $content);

                $meta = [
                    'name'        => $name,
                    'bucket'      => $bucket,
                    'size'        => strlen($content),
                    'md5Hash'     => base64_encode(md5($content, true)),
                    'blobKey'     => $blobKey,
                    'updated'     => gmdate('c'),
                ];
                $buckets[$bucket]['objects'][$name] = $meta;
                $this->capAssoc($buckets[$bucket]['objects']);
                return $meta;
            })(),
            'GetObject' => (function () use ($params, $buckets): array {
                $bucket = $this->validateBucketName($this->requireScalar($params, ['bucket'], 'bucket'));
                if (!isset($buckets[$bucket])) {
                    throw new GcpException('NOT_FOUND', "Bucket '{$bucket}' not found.", 404);
                }
                $name = $this->requireScalar($params, ['name', 'object'], 'name');
                $obj = $buckets[$bucket]['objects'][$name] ?? null;
                if (!$obj) {
                    throw new GcpException('NOT_FOUND', "Object '{$name}' not found.", 404);
                }
                $blobKey = (string) ($obj['blobKey'] ?? sha1($name));
                $blobPath = $this->blobPath($bucket, $blobKey);
                $obj['body'] = is_file($blobPath) ? (string) file_get_contents($blobPath) : '';
                return $obj;
            })(),
            'ListObjects' => (function () use ($params, $buckets): array {
                $bucket = $this->validateBucketName($this->requireScalar($params, ['bucket'], 'bucket'));
                if (!isset($buckets[$bucket])) {
                    throw new GcpException('NOT_FOUND', "Bucket '{$bucket}' not found.", 404);
                }
                return ['bucket' => $bucket, 'items' => array_values($buckets[$bucket]['objects'] ?? [])];
            })(),
            'DeleteObject' => (function () use ($params, &$buckets): array {
                $bucket = $this->validateBucketName($this->requireScalar($params, ['bucket'], 'bucket'));
                if (!isset($buckets[$bucket])) {
                    throw new GcpException('NOT_FOUND', "Bucket '{$bucket}' not found.", 404);
                }
                $name = $this->requireScalar($params, ['name', 'object'], 'name');
                $blobKey = (string) ($buckets[$bucket]['objects'][$name]['blobKey'] ?? sha1($name));
                $blobPath = $this->blobPath($bucket, $blobKey);
                unset($buckets[$bucket]['objects'][$name]);
                if (is_file($blobPath)) {
                    @unlink($blobPath);
                }
                return ['deleted' => true, 'name' => $name];
            })(),
        };
    }

    private function validateBucketName(string $name): string
    {
        $bucket = strtolower(trim($name));
        if (
            str_contains($bucket, '..') ||
            filter_var($bucket, FILTER_VALIDATE_IP) !== false ||
            preg_match('/^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/', $bucket) !== 1
        ) {
            throw new GcpException('INVALID_BUCKET_NAME', "Invalid GCS bucket name '{$name}'.", 400);
        }
        return $bucket;
    }

    private function bucketDir(string $bucket): string
    {
        return $this->storageDir . '/gcs/' . $bucket;
    }

    private function blobPath(string $bucket, string $blobKey): string
    {
        return $this->bucketDir($bucket) . '/' . $blobKey;
    }

    // -------------------------------------------------------------------------
    // Cloud Functions
    // -------------------------------------------------------------------------
    private function simulateFunctions(string $action, array $params, array &$state, bool &$dirty): array
    {
        $fns = &$state['functions'];
        if (!is_array($fns)) {
            $fns = [];
        }

        return match ($action) {
            'ListFunctions' => ['functions' => array_values($fns)],
            'CreateFunction' => (function () use ($params, &$fns): array {
                $name = $this->slug($this->requireScalar($params, ['name'], 'name'));
                $fn = [
                    'name'       => $name,
                    'runtime'    => $this->scalarParam($params, ['runtime'], 'python312'),
                    'entryPoint' => $this->scalarParam($params, ['entryPoint', 'entry_point'], 'handler'),
                    'status'     => 'ACTIVE',
                    'updateTime' => gmdate('c'),
                ];
                $fns[$name] = $fn;
                $this->capAssoc($fns);
                return $fn;
            })(),
            'GetFunction' => (function () use ($params, $fns): array {
                $name = $this->slug($this->requireScalar($params, ['name'], 'name'));
                if (!isset($fns[$name])) {
                    throw new GcpException('NOT_FOUND', "Function '{$name}' not found.", 404);
                }
                return $fns[$name];
            })(),
            'CallFunction' => (function () use ($params, $fns): array {
                $name = $this->slug($this->requireScalar($params, ['name'], 'name'));
                if (!isset($fns[$name])) {
                    throw new GcpException('NOT_FOUND', "Function '{$name}' not found.", 404);
                }
                return [
                    'executionId' => 'exec_' . bin2hex(random_bytes(6)),
                    'function'    => $name,
                    'result'      => ['simulated' => true, 'data' => $params['data'] ?? []],
                ];
            })(),
            'DeleteFunction' => (function () use ($params, &$fns): array {
                $name = $this->slug($this->requireScalar($params, ['name'], 'name'));
                unset($fns[$name]);
                return ['deleted' => true, 'name' => $name];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Pub/Sub
    // -------------------------------------------------------------------------
    private function simulatePubsub(string $action, array $params, array &$state, bool &$dirty): array
    {
        $topics = &$state['pubsub']['topics'];
        $subs = &$state['pubsub']['subscriptions'];
        if (!is_array($topics)) {
            $topics = [];
        }
        if (!is_array($subs)) {
            $subs = [];
        }

        return match ($action) {
            'CreateTopic' => (function () use ($params, &$topics): array {
                $topic = $this->slug($this->requireScalar($params, ['topic', 'name'], 'topic'));
                $topics[$topic] = ['name' => $topic, 'createdAt' => gmdate('c')];
                $this->capAssoc($topics);
                return $topics[$topic];
            })(),
            'ListTopics' => ['topics' => array_values($topics)],
            'DeleteTopic' => (function () use ($params, &$topics): array {
                $topic = $this->slug($this->requireScalar($params, ['topic', 'name'], 'topic'));
                unset($topics[$topic]);
                return ['deleted' => true, 'topic' => $topic];
            })(),
            'CreateSubscription' => (function () use ($params, $topics, &$subs): array {
                $topic = $this->slug($this->requireScalar($params, ['topic'], 'topic'));
                if (!isset($topics[$topic])) {
                    throw new GcpException('NOT_FOUND', "Topic '{$topic}' not found.", 404);
                }
                $sub = $this->slug($this->requireScalar($params, ['subscription', 'name'], 'subscription'));
                $subs[$sub] = ['name' => $sub, 'topic' => $topic, 'messages' => []];
                $this->capAssoc($subs);
                return $subs[$sub];
            })(),
            'Publish' => (function () use ($params, $topics, &$subs): array {
                $topic = $this->slug($this->requireScalar($params, ['topic'], 'topic'));
                if (!isset($topics[$topic])) {
                    throw new GcpException('NOT_FOUND', "Topic '{$topic}' not found.", 404);
                }
                $rawData = $params['data'] ?? $params['message'] ?? '';
                $data = is_scalar($rawData) ? (string) $rawData : json_encode($rawData, JSON_THROW_ON_ERROR);
                $this->boundedText($data);
                $msgId = (string) random_int(100000000, 999999999);
                foreach ($subs as &$sub) {
                    if (($sub['topic'] ?? '') === $topic) {
                        $sub['messages'][] = [
                            'messageId'   => $msgId,
                            'data'        => $data,
                            'publishTime' => gmdate('c'),
                            'ackDeadline' => 0,
                        ];
                        $this->capList($sub['messages']);
                    }
                }
                unset($sub);
                return ['messageIds' => [$msgId]];
            })(),
            'Pull' => (function () use ($params, &$subs): array {
                $sub = $this->slug($this->requireScalar($params, ['subscription', 'name'], 'subscription'));
                if (!isset($subs[$sub])) {
                    throw new GcpException('NOT_FOUND', "Subscription '{$sub}' not found.", 404);
                }
                $max = max(1, min(20, (int) ($params['maxMessages'] ?? 5)));
                $ackSec = max(5, min(600, (int) ($params['ackDeadlineSeconds'] ?? 30)));
                $now = time();
                $received = [];
                foreach ($subs[$sub]['messages'] as &$msg) {
                    if (($msg['ackDeadline'] ?? 0) <= $now) {
                        $msg['ackDeadline'] = $now + $ackSec;
                        $received[] = [
                            'ackId'   => $msg['messageId'],
                            'message' => [
                                'messageId'   => $msg['messageId'],
                                'data'        => $msg['data'],
                                'publishTime' => $msg['publishTime'],
                            ],
                        ];
                        if (count($received) >= $max) {
                            break;
                        }
                    }
                }
                unset($msg);
                return ['receivedMessages' => $received];
            })(),
            'Acknowledge' => (function () use ($params, &$subs): array {
                $sub = $this->slug($this->requireScalar($params, ['subscription', 'name'], 'subscription'));
                if (!isset($subs[$sub])) {
                    throw new GcpException('NOT_FOUND', "Subscription '{$sub}' not found.", 404);
                }
                $ackIds = $params['ackIds'] ?? [];
                if (!is_array($ackIds) || $ackIds === []) {
                    throw new GcpException('INVALID_ARGUMENT', 'ackIds is required.', 400);
                }
                $lookup = array_flip(array_map('strval', $ackIds));
                $subs[$sub]['messages'] = array_values(array_filter(
                    $subs[$sub]['messages'],
                    static fn(array $m): bool => !isset($lookup[(string) ($m['messageId'] ?? '')])
                ));
                return ['acknowledged' => count($ackIds)];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // IAM
    // -------------------------------------------------------------------------
    private function simulateIam(string $action, array $params, array &$state, bool &$dirty): array
    {
        $accounts = &$state['iam']['service_accounts'];
        if (!is_array($accounts)) {
            $accounts = [];
        }

        return match ($action) {
            'GetProjectPolicy' => [
                'version'  => 3,
                'bindings' => [['role' => 'roles/owner', 'members' => ['user:ops@sharpishly.com']]],
            ],
            'ListServiceAccounts' => ['accounts' => array_values($accounts)],
            'CreateServiceAccount' => (function () use ($params, &$accounts): array {
                $accountId = $this->slug($this->requireScalar($params, ['accountId', 'name'], 'accountId'));
                $project = $this->slug($this->scalarParam($params, ['project'], 'sharpishly-dev'));
                $email = "{$accountId}@{$project}.iam.gserviceaccount.com";
                if (isset($accounts[$email])) {
                    throw new GcpException('ALREADY_EXISTS', "Service account '{$email}' already exists.", 409);
                }
                $sa = [
                    'email'       => $email,
                    'displayName' => $this->boundedText($this->scalarParam($params, ['displayName'], $accountId)),
                    'createdAt'   => gmdate('c'),
                ];
                $accounts[$email] = $sa;
                $this->capAssoc($accounts);
                return $sa;
            })(),
            'DeleteServiceAccount' => (function () use ($params, &$accounts): array {
                $email = $this->requireScalar($params, ['email'], 'email');
                unset($accounts[$email]);
                return ['deleted' => true, 'email' => $email];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Cloud Run
    // -------------------------------------------------------------------------
    private function simulateRun(string $action, array $params, array &$state, bool &$dirty): array
    {
        $services = &$state['run']['services'];
        if (!is_array($services)) {
            $services = [];
        }

        return match ($action) {
            'ListServices' => ['services' => array_values($services)],
            'DeployService' => (function () use ($params, &$services): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'service'], 'name'));
                $region = $this->slug($this->scalarParam($params, ['region'], 'europe-west2'));
                $svc = [
                    'name'       => $name,
                    'region'     => $region,
                    'image'      => $this->scalarParam($params, ['image'], 'gcr.io/sharpishly/app:latest'),
                    'uri'        => "https://{$name}-sim.{$region}.run.app",
                    'conditions' => 'Ready',
                    'updatedAt'  => gmdate('c'),
                ];
                $services[$name] = $svc;
                $this->capAssoc($services);
                return $svc;
            })(),
            'GetService' => (function () use ($params, $services): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'service'], 'name'));
                if (!isset($services[$name])) {
                    throw new GcpException('NOT_FOUND', "Cloud Run service '{$name}' not found.", 404);
                }
                return $services[$name];
            })(),
            'DeleteService' => (function () use ($params, &$services): array {
                $name = $this->slug($this->requireScalar($params, ['name', 'service'], 'name'));
                unset($services[$name]);
                return ['deleted' => true, 'name' => $name];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------
    private function slug(string $value): string
    {
        $clean = strtolower(trim($value));
        if (preg_match('/^[a-z0-9][a-z0-9._-]{0,79}$/', $clean) !== 1) {
            throw new GcpException('INVALID_ARGUMENT', "Invalid GCP identifier '{$value}'.", 400);
        }
        return $clean;
    }

    private function boundedText(string $text): string
    {
        if (strlen($text) > self::MAX_BODY_BYTES) {
            throw new GcpException('PAYLOAD_TOO_LARGE', 'Payload exceeds maximum size.', 413);
        }
        return $text;
    }

    private function requireScalar(array $params, array $keys, string $label): string
    {
        $val = $this->scalarParam($params, $keys, '');
        if ($val === '') {
            throw new GcpException('MISSING_PARAMETER', "{$label} is required.", 400);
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

    private function capList(array &$items): void
    {
        if (count($items) > self::MAX_ITEMS_PER_BUCKET) {
            $items = array_slice($items, -self::MAX_ITEMS_PER_BUCKET);
        }
    }

    private function loadState(): array
    {
        $default = [
            'compute'   => [],
            'storage'   => ['buckets' => []],
            'functions' => [],
            'pubsub'    => ['topics' => [], 'subscriptions' => []],
            'iam'       => ['service_accounts' => []],
            'run'       => ['services' => []],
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
            throw new RuntimeException('Failed to open temp GCP state file.');
        }
        try {
            if (fwrite($fh, $json . PHP_EOL) === false) {
                throw new RuntimeException('Failed to write GCP state.');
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
            throw new RuntimeException('Failed to persist GCP state.');
        }
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Cannot create storage dir: {$dir}");
        }
    }

    private function removeDir(string $dir): void
    {
        if (!is_dir($dir)) {
            return;
        }
        $items = scandir($dir);
        if ($items !== false) {
            foreach ($items as $item) {
                if ($item === '.' || $item === '..') {
                    continue;
                }
                $path = $dir . '/' . $item;
                is_dir($path) ? $this->removeDir($path) : @unlink($path);
            }
        }
        @rmdir($dir);
    }
}
