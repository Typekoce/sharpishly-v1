<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/** Runs a fixed set of docker CLI commands. No shell is involved. */
final class DockerModel
{
    private const ACTIONS = ['start', 'stop', 'restart'];

    public function containers(): array
    {
        $out = $this->docker(['ps', '--all', '--format', '{{json .}}']);
        $rows = array_filter(array_map(
            fn(string $line) => json_decode($line, true),
            explode("\n", $out)
        ), 'is_array');

        return array_values(array_map(fn(array $r): array => [
            'id' => $r['ID'], 'name' => $r['Names'], 'image' => $r['Image'],
            'state' => $r['State'], 'status' => $r['Status'],
        ], $rows));
    }

    public function logs(string $id): string
    {
        return $this->docker(['logs', '--tail', '100', $this->validId($id)]);
    }

    public function act(string $action, string $id): void
    {
        if (!in_array($action, self::ACTIONS, true)) {
            throw new RuntimeException('Unknown action');
        }
        $this->docker([$action, $this->validId($id)]);
    }

    private function validId(string $id): string
    {
        if (!preg_match('/^[a-f0-9]{12,64}$/', $id)) {
            throw new RuntimeException('Invalid container ID');
        }
        return $id;
    }

    /** @param list<string> $args */
    private function docker(array $args): string
    {
        if (getenv('DOCKER_MODULE_ENABLED') !== '1') {
            throw new RuntimeException('Docker module is disabled');
        }
        $proc = proc_open(['docker', ...$args], [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes);
        if (!is_resource($proc)) {
            throw new RuntimeException('Could not run docker');
        }
        $out = (string) stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        if (proc_close($proc) !== 0) {
            error_log('docker failed: ' . $out);
            throw new RuntimeException('Docker command failed. See the server log.');
        }
        return $out;
    }
}
