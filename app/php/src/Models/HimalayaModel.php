<?php

declare(strict_types=1);

namespace App\Models;

use App\Exceptions\HimalayaException;
use InvalidArgumentException;
use RuntimeException;

class HimalayaModel extends BaseModel
{
    public const SERVICE_ACTIONS = [
        'accounts' => [
            'ListAccounts',
        ],
        'folders' => [
            'ListFolders',
        ],
        'envelopes' => [
            'ListEnvelopes',
        ],
        'messages' => [
            'ReadMessage',
            'SendMessage',
            'SaveDraft',
            'DeleteMessage',
            'MoveMessage',
            'CopyMessage',
            'FlagMessage',
        ],
        'attachments' => [
            'DownloadAttachments',
        ],
    ];

    private const MAX_OUTPUT_BYTES = 1048576;
    private const MAX_STORED_ITEMS = 500;
    private const CLI_TIMEOUT_SECONDS = 25;

    private string $storageDir;
    private string $stateFile;
    private string $lockFile;
    private string $binaryPath;
    private bool $simulateMode;

    public function __construct()
    {
        parent::__construct();

        $dir = method_exists($this, 'storage')
            ? (string) $this->storage('himalaya')
            : dirname(__DIR__, 2) . '/storage/himalaya';

        $this->ensureDir($dir);
        $this->storageDir   = rtrim($dir, '/');
        $this->stateFile    = $this->storageDir . '/state.json';
        $this->lockFile     = $this->stateFile . '.lock';
        $this->binaryPath   = $this->resolveBinary();
        $this->simulateMode = $this->resolveSimulateMode();
    }

    public function hasService(string $service): bool
    {
        return isset(self::SERVICE_ACTIONS[$service]);
    }

    public function supportedActions(string $service): array
    {
        return self::SERVICE_ACTIONS[$service] ?? [];
    }

    public function isSimulateMode(): bool
    {
        return $this->simulateMode;
    }

    public function dispatch(string $service, string $action, array $params): array
    {
        if (!$this->hasService($service)) {
            throw new HimalayaException('INVALID_SERVICE', "Unknown Himalaya service '{$service}'.", 400);
        }
        if (!in_array($action, self::SERVICE_ACTIONS[$service], true)) {
            throw new HimalayaException('INVALID_ACTION', "Unsupported action '{$action}' for '{$service}'.", 400);
        }

        $account  = $this->optionalAccount($params);
        $folder   = $this->optionalFolder($params);
        $forceSim = filter_var($params['simulate'] ?? $params['dry_run'] ?? false, FILTER_VALIDATE_BOOL);

        if ($this->simulateMode || $forceSim) {
            return $this->dispatchSimulated($service, $action, $params, $account, $folder);
        }

        $argv  = $this->buildCliArgs($service, $action, $params, $account, $folder);
        $stdin = ($action === 'SendMessage' || $action === 'SaveDraft')
            ? $this->buildMessagePayload($params)
            : null;

        $raw = $this->runCli($argv, $stdin);

        $decoded = json_decode($raw, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            return [
                'mode'    => 'live',
                'account' => $account,
                'folder'  => $folder,
                'output'  => $decoded,
            ];
        }

        return [
            'mode'    => 'live',
            'account' => $account,
            'folder'  => $folder,
            'raw'     => trim($raw),
        ];
    }

    // -------------------------------------------------------------------------
    // CLI Construction & Execution
    // -------------------------------------------------------------------------
    private function resolveBinary(): string
    {
        $env = getenv('HIMALAYA_BIN');
        if (is_string($env) && trim($env) !== '') {
            return trim($env);
        }
        return '/usr/local/bin/himalaya';
    }

    private function resolveSimulateMode(): bool
    {
        $env = getenv('HIMALAYA_SIMULATE');
        if ($env !== false && filter_var($env, FILTER_VALIDATE_BOOL)) {
            return true;
        }
        $bin = $this->binaryPath;
        if (is_file($bin) && is_executable($bin)) {
            return false;
        }
        $found = trim((string) @shell_exec('command -v himalaya 2>/dev/null'));
        return $found === '';
    }

    private function buildCliArgs(string $service, string $action, array $params, ?string $account, string $folder): array
    {
        $bin = $this->binaryPath;
        if (!is_file($bin) || !is_executable($bin)) {
            $found = trim((string) @shell_exec('command -v himalaya 2>/dev/null'));
            if ($found === '') {
                throw new HimalayaException('BINARY_NOT_FOUND', 'himalaya CLI binary not found; set HIMALAYA_SIMULATE=1 for local testing.', 503);
            }
            $bin = $found;
        }

        $flagCmd = strtolower(trim((string) (getenv('HIMALAYA_FLAG_CMD') ?: 'message')));
        $flag    = $this->requireFlag($params);
        $id      = $action === 'FlagMessage' ? $this->requireId($params) : '';

        $flagArgs = match ($flagCmd) {
            'top-level', 'toplevel', 'v1' => ['flag', 'add', '--flag', strtolower($flag), $id],
            default                       => ['message', 'flag', 'add', $id, $flag],
        };

        $folderScoped = in_array([$service, $action], [
            ['envelopes', 'ListEnvelopes'],
            ['messages', 'ReadMessage'],
            ['messages', 'DeleteMessage'],
            ['messages', 'MoveMessage'],
            ['messages', 'CopyMessage'],
            ['messages', 'FlagMessage'],
            ['attachments', 'DownloadAttachments'],
        ], true);

        $args = match ([$service, $action]) {
            ['accounts', 'ListAccounts']         => ['account', 'list'],
            ['folders', 'ListFolders']           => ['folder', 'list'],
            ['envelopes', 'ListEnvelopes']       => [
                'envelope', 'list',
                '--page', (string) max(1, (int) ($params['page'] ?? 1)),
                '--page-size', (string) max(1, min(100, (int) ($params['page_size'] ?? 20))),
            ],
            ['messages', 'ReadMessage']          => ['message', 'read', $this->requireId($params)],
            ['messages', 'SendMessage']          => ['template', 'send'],
            ['messages', 'SaveDraft']            => ['template', 'save'],
            ['messages', 'DeleteMessage']        => ['message', 'delete', $this->requireId($params)],
            ['messages', 'MoveMessage']          => ['message', 'move', $this->requireId($params), $this->requireFolder($params, 'target_folder')],
            ['messages', 'CopyMessage']          => ['message', 'copy', $this->requireId($params), $this->requireFolder($params, 'target_folder')],
            ['messages', 'FlagMessage']          => $flagArgs,
            ['attachments', 'DownloadAttachments'] => ['attachment', 'download', $this->requireId($params)],
            default => throw new HimalayaException('INVALID_ACTION', "Unsupported action '{$action}'.", 400),
        };

        $cmd = [$bin];
        if ($account !== null) {
            $cmd[] = '--account';
            $cmd[] = $account;
        }

        array_push($cmd, ...$args);

        if ($folderScoped) {
            $folderFlag = trim((string) (getenv('HIMALAYA_FOLDER_FLAG') ?: '--folder'));
            if ($folderFlag !== '') {
                $cmd[] = $folderFlag;
                $cmd[] = $folder;
            }
        }

        $outputMode = strtolower(trim((string) (getenv('HIMALAYA_OUTPUT_MODE') ?: 'output-json')));
        if ($outputMode === 'json') {
            $cmd[] = '--json';
        } elseif ($outputMode !== 'none') {
            $cmd[] = '--output';
            $cmd[] = 'json';
        }

        return $cmd;
    }

    private function buildMessagePayload(array $params): string
    {
        $from    = $this->requireEmail($params, ['from'], 'from');
        $to      = $this->requireEmail($params, ['to'], 'to');
        $subject = $this->requireScalar($params, ['subject'], 'subject');
        $body    = $this->requireScalar($params, ['body'], 'body');

        return "From: {$from}\nTo: {$to}\nSubject: {$subject}\n\n{$body}\n";
    }

    private function runCli(array $argv, ?string $stdin): string
    {
        $cmdSummary = implode(' ', array_map(
            static fn(string $part): string => escapeshellarg($part),
            $argv
        ));
        error_log('HimalayaModel argv: ' . $cmdSummary);

        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ];

        $env = $_ENV;
        $home = getenv('HOME');
        if (is_string($home) && $home !== '') {
            $env['HOME'] = $home;
        }
        foreach (['GPG_TTY', 'GNUPGHOME', 'PASSWORD_STORE_DIR', 'PATH'] as $key) {
            $val = getenv($key);
            if (is_string($val) && $val !== '') {
                $env[$key] = $val;
            }
        }

        $proc = @proc_open($argv, $descriptors, $pipes, $this->storageDir, $env);
        if (!is_resource($proc)) {
            throw new RuntimeException('Failed to spawn himalaya process.');
        }

        if ($stdin !== null) {
            fwrite($pipes[0], $stdin);
        }
        fclose($pipes[0]);

        stream_set_blocking($pipes[1], false);
        stream_set_blocking($pipes[2], false);

        $stdout = '';
        $stderr = '';
        $deadline = microtime(true) + self::CLI_TIMEOUT_SECONDS;

        while (true) {
            $status = proc_get_status($proc);
            $stdout .= (string) fread($pipes[1], 8192);
            $stderr .= (string) fread($pipes[2], 8192);

            if (strlen($stdout) > self::MAX_OUTPUT_BYTES || strlen($stderr) > self::MAX_OUTPUT_BYTES) {
                proc_terminate($proc, 9);
                fclose($pipes[1]);
                fclose($pipes[2]);
                proc_close($proc);
                throw new HimalayaException('OUTPUT_TOO_LARGE', 'himalaya output exceeded size limit.', 502);
            }

            if (!$status['running']) {
                break;
            }
            if (microtime(true) >= $deadline) {
                proc_terminate($proc, 9);
                fclose($pipes[1]);
                fclose($pipes[2]);
                proc_close($proc);
                throw new HimalayaException('CLI_TIMEOUT', 'himalaya command timed out.', 504);
            }
            usleep(25000);
        }

        $stdout .= (string) stream_get_contents($pipes[1]);
        $stderr .= (string) stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);

        $exitCode = proc_close($proc);
        if ($exitCode !== 0) {
            error_log('HimalayaModel CLI error (' . $exitCode . '): ' . trim($stderr));
            throw new HimalayaException('CLI_ERROR', 'himalaya command failed.', 502);
        }

        return $stdout;
    }

    // -------------------------------------------------------------------------
    // Simulated Local Mode (Atomic JSON State)
    // -------------------------------------------------------------------------
    private function dispatchSimulated(string $service, string $action, array $params, ?string $account, string $folder): array
    {
        $lock = fopen($this->lockFile, 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            throw new RuntimeException('Could not acquire Himalaya state lock.');
        }

        try {
            $state = $this->loadState();
            $acctKey = $account ?? 'default';
            $bucket = &$state['accounts'][$acctKey];
            if (!is_array($bucket)) {
                $bucket = [
                    'folders'  => ['INBOX', 'Sent', 'Drafts', 'Archive', 'Trash'],
                    'messages' => [],
                    'drafts'   => [],
                ];
            }

            $dirty = false;
            $result = match ([$service, $action]) {
                ['accounts', 'ListAccounts'] => [
                    'accounts' => array_map(
                        static fn(string $name): array => ['name' => $name, 'default' => $name === $acctKey],
                        array_keys($state['accounts'])
                    ),
                ],
                ['folders', 'ListFolders'] => [
                    'folders' => $bucket['folders'],
                ],
                ['envelopes', 'ListEnvelopes'] => [
                    'folder'    => $folder,
                    'envelopes' => array_values(array_filter(
                        $bucket['messages'],
                        static fn(array $m): bool => ($m['folder'] ?? 'INBOX') === $folder
                    )),
                ],
                ['messages', 'ReadMessage'] => (function () use ($params, $bucket): array {
                    $id = $this->requireId($params);
                    if (!isset($bucket['messages'][$id])) {
                        throw new HimalayaException('MESSAGE_NOT_FOUND', "Message '{$id}' not found.", 404);
                    }
                    return $bucket['messages'][$id];
                })(),
                ['messages', 'SendMessage'] => (function () use ($params, &$bucket, &$dirty): array {
                    $payload = $this->buildMessagePayload($params);
                    $id = 'msg_' . bin2hex(random_bytes(5));
                    $msg = [
                        'id'        => $id,
                        'folder'    => 'Sent',
                        'from'      => trim((string) $params['from']),
                        'to'        => trim((string) $params['to']),
                        'subject'   => trim((string) $params['subject']),
                        'body'      => trim((string) $params['body']),
                        'flags'     => ['Seen'],
                        'raw_bytes' => strlen($payload),
                        'sent_at'   => gmdate('c'),
                    ];
                    $bucket['messages'][$id] = $msg;
                    $this->capAssoc($bucket['messages']);
                    $dirty = true;
                    return ['id' => $id, 'folder' => 'Sent', 'status' => 'queued_simulated'];
                })(),
                ['messages', 'SaveDraft'] => (function () use ($params, &$bucket, &$dirty): array {
                    $id = 'draft_' . bin2hex(random_bytes(5));
                    $draft = [
                        'id'       => $id,
                        'folder'   => 'Drafts',
                        'from'     => $this->scalarParam($params, ['from'], 'ops@sharpishly.com'),
                        'to'       => $this->scalarParam($params, ['to'], ''),
                        'subject'  => $this->scalarParam($params, ['subject'], '(no subject)'),
                        'body'     => $this->scalarParam($params, ['body'], ''),
                        'saved_at' => gmdate('c'),
                    ];
                    $bucket['drafts'][$id] = $draft;
                    $this->capAssoc($bucket['drafts']);
                    $dirty = true;
                    return $draft;
                })(),
                ['messages', 'DeleteMessage'] => (function () use ($params, &$bucket, &$dirty): array {
                    $id = $this->requireId($params);
                    if (!isset($bucket['messages'][$id])) {
                        throw new HimalayaException('MESSAGE_NOT_FOUND', "Message '{$id}' not found.", 404);
                    }
                    $bucket['messages'][$id]['folder'] = 'Trash';
                    $dirty = true;
                    return ['id' => $id, 'folder' => 'Trash'];
                })(),
                ['messages', 'MoveMessage'] => (function () use ($params, $folder, &$bucket, &$dirty): array {
                    $id = $this->requireId($params);
                    $target = $this->requireFolder($params, 'target_folder');
                    if (!isset($bucket['messages'][$id])) {
                        throw new HimalayaException('MESSAGE_NOT_FOUND', "Message '{$id}' not found.", 404);
                    }
                    $bucket['messages'][$id]['folder'] = $target;
                    if (!in_array($target, $bucket['folders'], true)) {
                        $bucket['folders'][] = $target;
                    }
                    $dirty = true;
                    return ['id' => $id, 'from' => $folder, 'to' => $target];
                })(),
                ['messages', 'CopyMessage'] => (function () use ($params, &$bucket, &$dirty): array {
                    $id = $this->requireId($params);
                    $target = $this->requireFolder($params, 'target_folder');
                    if (!isset($bucket['messages'][$id])) {
                        throw new HimalayaException('MESSAGE_NOT_FOUND', "Message '{$id}' not found.", 404);
                    }
                    $copyId = 'msg_' . bin2hex(random_bytes(5));
                    $copy = $bucket['messages'][$id];
                    $copy['id'] = $copyId;
                    $copy['folder'] = $target;
                    $bucket['messages'][$copyId] = $copy;
                    $this->capAssoc($bucket['messages']);
                    $dirty = true;
                    return ['id' => $copyId, 'copied_from' => $id, 'folder' => $target];
                })(),
                ['messages', 'FlagMessage'] => (function () use ($params, &$bucket, &$dirty): array {
                    $id = $this->requireId($params);
                    $flag = $this->requireFlag($params);
                    if (!isset($bucket['messages'][$id])) {
                        throw new HimalayaException('MESSAGE_NOT_FOUND', "Message '{$id}' not found.", 404);
                    }
                    $flags = $bucket['messages'][$id]['flags'] ?? [];
                    if (!in_array($flag, $flags, true)) {
                        $flags[] = $flag;
                    }
                    $bucket['messages'][$id]['flags'] = $flags;
                    $dirty = true;
                    return ['id' => $id, 'flags' => $flags];
                })(),
                ['attachments', 'DownloadAttachments'] => [
                    'id'          => $this->requireId($params),
                    'attachments' => [],
                ],
                default => throw new HimalayaException('INVALID_ACTION', "Unsupported action '{$action}'.", 400),
            };

            if ($dirty) {
                $this->saveState($state);
            }

            return [
                'mode'    => 'simulated',
                'account' => $acctKey,
                'folder'  => $folder,
                'output'  => $result,
            ];
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    // -------------------------------------------------------------------------
    // Strict Input Validation
    // -------------------------------------------------------------------------
    private function optionalAccount(array $params): ?string
    {
        $val = $this->scalarParam($params, ['account'], '');
        if ($val === '') {
            return null;
        }
        if (preg_match('/^[A-Za-z0-9._-]{1,64}$/', $val) !== 1) {
            throw new HimalayaException('INVALID_ACCOUNT', 'Invalid Himalaya account name.', 400);
        }
        return $val;
    }

    private function optionalFolder(array $params): string
    {
        $val = $this->scalarParam($params, ['folder'], 'INBOX');
        if (preg_match('/^[A-Za-z0-9._\/ -]{1,128}$/', $val) !== 1 || str_contains($val, '..')) {
            throw new HimalayaException('INVALID_FOLDER', 'Invalid folder name.', 400);
        }
        return trim($val);
    }

    private function requireFolder(array $params, string $key): string
    {
        $val = $this->requireScalar($params, [$key], $key);
        if (preg_match('/^[A-Za-z0-9._\/ -]{1,128}$/', $val) !== 1 || str_contains($val, '..')) {
            throw new HimalayaException('INVALID_FOLDER', "Invalid {$key} name.", 400);
        }
        return trim($val);
    }

    private function requireId(array $params): string
    {
        $id = $this->requireScalar($params, ['id', 'message_id'], 'id');
        if (preg_match('/^[A-Za-z0-9._-]{1,128}$/', $id) !== 1) {
            throw new HimalayaException('INVALID_ID', 'Invalid message ID.', 400);
        }
        return $id;
    }

    private function requireFlag(array $params): string
    {
        $flag = $this->requireScalar($params, ['flag'], 'flag');
        if (!in_array($flag, ['Seen', 'Answered', 'Flagged', 'Deleted', 'Draft'], true)) {
            throw new HimalayaException('INVALID_FLAG', 'Unsupported IMAP flag.', 400);
        }
        return $flag;
    }

    private function requireEmail(array $params, array $keys, string $label): string
    {
        $val = $this->requireScalar($params, $keys, $label);
        if (preg_match('/[\r\n]/', $val) === 1 || filter_var($val, FILTER_VALIDATE_EMAIL) === false) {
            throw new HimalayaException('INVALID_EMAIL', "Invalid {$label} address.", 400);
        }
        return $val;
    }

    private function requireScalar(array $params, array $keys, string $label): string
    {
        $val = $this->scalarParam($params, $keys, '');
        if ($val === '') {
            throw new HimalayaException('MISSING_PARAMETER', "{$label} is required.", 400);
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
        if (count($items) > self::MAX_STORED_ITEMS) {
            $items = array_slice($items, -self::MAX_STORED_ITEMS, null, true);
        }
    }

    private function loadState(): array
    {
        $default = ['accounts' => []];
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
            throw new RuntimeException('Failed to open temp Himalaya state file.');
        }
        try {
            if (fwrite($fh, $json . PHP_EOL) === false) {
                throw new RuntimeException('Failed to write Himalaya state.');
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
            throw new RuntimeException('Failed to persist Himalaya state.');
        }
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Cannot create storage dir: {$dir}");
        }
    }
}