<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/** Runs a fixed set of docker CLI commands. No shell is involved. */
final class DockerModel
{
    private const ACTIONS = ['start', 'stop', 'restart', 'rm'];

    /** Reads an env.php constant, falling back to the environment. */
    public static function setting(string $name): string
    {
        return trim((string) (defined($name) ? constant($name) : getenv($name)));
    }


/** @param list<string> $args */
private function docker(array $args): string
{
    [$code, $out] = $this->dockerRun($args);
    if ($code !== 0) {
        error_log('docker failed: ' . $out);
        throw new RuntimeException('Docker command failed. See the server log.');
    }
    return $out;
}

/** @return array{0:int,1:string} */
private function dockerRun(array $args): array
{
    if (self::setting('DOCKER_MODULE_ENABLED') !== '1') {
        throw new RuntimeException('Docker module is disabled');
    }
    $proc = proc_open(['timeout', '120', 'docker', ...$args], [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes);
    if (!is_resource($proc)) {
        throw new RuntimeException('Could not run docker');
    }
    $out = (string) stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    return [proc_close($proc), $out];
}

/** @param list<string> $cmd @return array{0:int,1:string} */
public function exec(string $container, array $cmd): array
{
    if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/D', $container)) {
        throw new RuntimeException('Invalid container name');
    }
    return $this->dockerRun(['exec', $container, ...$cmd]);
}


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

    /** Commands typed on the screen. No other verbs or flags are accepted. */
    private const PLAIN = [
        'ps' => ['ps', '--all'], 'images' => ['images'], 'version' => ['version'],
        'info' => ['info'], 'stats' => ['stats', '--no-stream'],
    ];
    private const WITH_TARGET = [
        'logs' => ['logs', '--tail', '100'], 'inspect' => ['inspect'], 'pull' => ['pull'],
        'run' => ['run', '--detach'], 'start' => ['start'], 'stop' => ['stop'],
        'restart' => ['restart'], 'rm' => ['rm'], 'rmi' => ['rmi'],
    ];

    public function command(string $line): string
    {
        $words = preg_split('/\s+/', trim($line), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if (($words[0] ?? '') === 'docker') {
            array_shift($words);
        }
        $verb = $words[0] ?? '';

        if (count($words) === 1 && isset(self::PLAIN[$verb])) {
            return $this->docker(self::PLAIN[$verb]);
        }
        // A target can never start with "-", so it cannot smuggle in a flag.
        if (count($words) === 2 && isset(self::WITH_TARGET[$verb])
            && preg_match('#^[A-Za-z0-9][A-Za-z0-9._/:@-]{0,254}$#D', $words[1])) {
            return $this->docker([...self::WITH_TARGET[$verb], $words[1]]);
        }
        throw new RuntimeException('Not allowed. Use: ' . implode(', ', array_keys(self::PLAIN))
            . ', or one of ' . implode(', ', array_keys(self::WITH_TARGET)) . ' followed by a name');
    }

    public function commands(): array
    {
        return [
            ...array_map(fn($v) => ['name' => $v, 'target' => false], array_keys(self::PLAIN)),
            ...array_map(fn($v) => ['name' => $v, 'target' => true], array_keys(self::WITH_TARGET)),
        ];
}

    public function runTest(): void
    {
        $this->docker(['run', '--name', 'agent-test', 'hello-world']);
    }

    private function validId(string $id): string
    {
        if (!preg_match('/^[a-f0-9]{12,64}$/', $id)) {
            throw new RuntimeException('Invalid container ID');
        }
        return $id;
    }

    // /** @param list<string> $args */
    // private function docker(array $args): string
    // {
    //     if (self::setting('DOCKER_MODULE_ENABLED') !== '1') {
    //         throw new RuntimeException('Docker module is disabled');
    //     }
    //     $proc = proc_open(['timeout', '120', 'docker', ...$args], [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes);
    //     if (!is_resource($proc)) {
    //         throw new RuntimeException('Could not run docker');
    //     }
    //     $out = (string) stream_get_contents($pipes[1]);
    //     fclose($pipes[1]);
    //     if (proc_close($proc) !== 0) {
    //         error_log('docker failed: ' . $out);
    //         throw new RuntimeException('Docker command failed. See the server log.');
    //     }
    //     return $out;
    // }
}
