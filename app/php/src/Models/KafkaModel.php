<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/**
 * Runs a fixed set of Kafka CLI commands (kafka-topics, kafka-consumer-groups,
 * kafka-console-consumer). No shell is involved. Requires KAFKA_MODULE_ENABLED=1
 * and Kafka CLI tools on PATH (or via KAFKA_HOME). Settings may be env.php
 * constants or environment variables.
 */
final class KafkaModel
{
    private const ACTIONS = ['create-topic', 'delete-topic'];
    private const DEFAULT_BOOTSTRAP = 'localhost:9092';

    public function topics(): array
    {
        $out = $this->kafka(['kafka-topics', '--bootstrap-server', $this->bootstrap(), '--list']);
        $names = array_values(array_filter(array_map('trim', explode("\n", $out))));
        return array_map(fn(string $n): array => ['name' => $n], $names);
    }

    public function topic(string $name): array
    {
        $name = $this->validTopic($name);
        $out = $this->kafka([
            'kafka-topics',
            '--bootstrap-server', $this->bootstrap(),
            '--describe',
            '--topic', $this->literal($name),
        ]);
        return ['name' => $name, 'description' => trim($out)];
    }

    public function groups(): array
    {
        $out = $this->kafka([
            'kafka-consumer-groups',
            '--bootstrap-server', $this->bootstrap(),
            '--list',
        ]);
        $ids = array_values(array_filter(array_map('trim', explode("\n", $out))));
        return array_map(fn(string $id): array => ['id' => $id], $ids);
    }

    public function group(string $id): array
    {
        $id = $this->validGroup($id);
        $out = $this->kafka([
            'kafka-consumer-groups',
            '--bootstrap-server', $this->bootstrap(),
            '--describe',
            '--group', $id,
        ]);
        return ['id' => $id, 'description' => trim($out)];
    }

    public function messages(string $topic): string
    {
        $topic = $this->validTopic($topic);
        // Reads the first 20 messages still retained.
        // Timeout keeps the process from hanging when the topic is empty.
        return $this->kafka([
            'kafka-console-consumer',
            '--bootstrap-server', $this->bootstrap(),
            '--topic', $topic,
            '--from-beginning',
            '--max-messages', '20',
            '--timeout-ms', '8000',
        ], allowTimeout: true);
    }

    /**
     * @param array<string, mixed> $options
     */
    public function act(string $action, string $name, array $options = []): void
    {
        if (!in_array($action, self::ACTIONS, true)) {
            throw new RuntimeException('Unknown action');
        }
        $name = $this->validTopic($name);
        if (str_starts_with($name, '__')) {
            throw new RuntimeException('Internal topics cannot be changed');
        }

        if ($action === 'create-topic') {
            $partitions = max(1, min(100, (int) ($options['partitions'] ?? 1)));
            $replication = max(1, min(10, (int) ($options['replication'] ?? 1)));
            $this->kafka([
                'kafka-topics',
                '--bootstrap-server', $this->bootstrap(),
                '--create',
                '--topic', $name,
                '--partitions', (string) $partitions,
                '--replication-factor', (string) $replication,
            ]);
            return;
        }

        // delete-topic
        $this->kafka([
            'kafka-topics',
            '--bootstrap-server', $this->bootstrap(),
            '--delete',
            '--topic', $this->literal($name),
        ]);
    }

    private function bootstrap(): string
    {
        $bs = self::setting('KAFKA_BOOTSTRAP_SERVERS');
        if ($bs !== '') {
            // Basic sanity: host:port[,host:port...]
            if (!preg_match('/^[a-zA-Z0-9._:-]+(?:,[a-zA-Z0-9._:-]+)*$/', $bs)) {
                throw new RuntimeException('Invalid KAFKA_BOOTSTRAP_SERVERS');
            }
            return $bs;
        }
        return self::DEFAULT_BOOTSTRAP;
    }

    public static function setting(string $name): string
    {
        return trim((string) (defined($name) ? constant($name) : getenv($name)));
    }

    /** kafka-topics reads --topic as a regular expression, where "." matches anything. */
    private function literal(string $topic): string
    {
        return str_replace('.', '\\.', $topic);
    }

    private function validTopic(string $name): string
    {
        // Kafka topic name rules (simplified): letters, digits, ., _, -
        if (!preg_match('/^[a-zA-Z0-9._-]{1,249}$/D', $name) || $name === '.' || $name === '..') {
            throw new RuntimeException('Invalid topic name');
        }
        return $name;
    }

    private function validGroup(string $id): string
    {
        if (!preg_match('/^[a-zA-Z0-9._-]{1,255}$/', $id)) {
            throw new RuntimeException('Invalid consumer group id');
        }
        return $id;
    }

    /** @param list<string> $args First element is the script name, without .sh */
    private function kafka(array $args, bool $allowTimeout = false): string
    {
        if (self::setting('KAFKA_MODULE_ENABLED') !== '1') {
            throw new RuntimeException('Kafka module is disabled');
        }

        $bin = array_shift($args);
        $home = rtrim(self::setting('KAFKA_HOME'), '/');
        if ($home !== '' && is_executable("{$home}/bin/{$bin}.sh")) {
            $bin = "{$home}/bin/{$bin}.sh";
        }

        // PHP-FPM often clears the environment, so pass what the Java scripts need.
        $env = [
            'PATH' => getenv('PATH') ?: '/usr/local/bin:/usr/bin:/bin',
            'LOG_DIR' => sys_get_temp_dir() . '/kafka-cli-logs',
        ];
        if (self::setting('JAVA_HOME') !== '') {
            $env['JAVA_HOME'] = self::setting('JAVA_HOME');
        }

        $errors = tmpfile();
        $proc = proc_open(['timeout', '30', $bin, ...$args], [1 => ['pipe', 'w'], 2 => $errors], $pipes, null, $env);
        if (!is_resource($proc)) {
            throw new RuntimeException('Could not run Kafka CLI');
        }
        $out = (string) stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        $code = proc_close($proc);
        rewind($errors);
        $log = (string) stream_get_contents($errors);
        fclose($errors);

        // The console consumer reports a TimeoutException when it runs out of messages.
        $finished = $code === 0 || ($allowTimeout && str_contains($log, 'TimeoutException') && str_contains($log, 'Processed a total of'));
        if (!$finished) {
            error_log("kafka failed ({$code}): {$log}{$out}");
            throw new RuntimeException('Kafka command failed. See the server log.');
        }
        return $out;
    }
}
