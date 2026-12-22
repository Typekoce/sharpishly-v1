<?php

declare(strict_types=1);

namespace App\Models;

use RuntimeException;

class TestModel extends BaseModel
{
    private const DEFAULT_MODEL = 'qwen2.5:0.5b';
    private const STALE_IN_FLIGHT_SECONDS = 900;

    private string $mcpEndpoint;

    public function __construct()
    {
        parent::__construct();
        $this->mcpEndpoint = getenv('MCP_EXECUTE_URL') ?: 'http://127.0.0.1:8000/mcp/execute';
    }

    public function readInboxJson(): array
    {
        $path = $this->latestSnapshotPath();
        if ($path === null) {
            return [];
        }

        $decoded = json_decode((string) file_get_contents($path), true);
        return is_array($decoded['inbox'] ?? null) ? $decoded['inbox'] : [];
    }

    public function readAndReplyInbox(array $options = []): array
    {
        $dryRun   = array_key_exists('dry_run', $options) ? (bool) $options['dry_run'] : true;
        $limit    = max(1, min(100, (int) ($options['limit'] ?? 25)));
        $messages = array_slice($this->readInboxJson(), 0, $limit);

        $summary = [
            'total_seen' => count($messages),
            'sent'       => 0,
            'dry_run'    => 0,
            'skipped'    => 0,
            'failed'     => 0,
            'items'      => [],
        ];

        return $this->withLedgerLock(function (string $ledgerPath) use ($messages, $dryRun, $summary): array {
            $ledger = $this->readJsonMap($ledgerPath);

            foreach ($messages as $msg) {
                if (!is_array($msg)) {
                    continue;
                }

                $id      = trim((string) ($msg['id'] ?? $msg['uid'] ?? ''));
                $from    = (string) ($msg['from'] ?? '');
                $subject = (string) ($msg['subject'] ?? '(no subject)');
                $address = $this->extractAddress($from);

                if ($id === '' || $address === '' || $this->isLoopOrAutomated($msg, $address)) {
                    $summary['skipped']++;
                    $summary['items'][] = ['id' => $id, 'status' => 'skipped', 'reason' => 'filtered_sender_or_id'];
                    continue;
                }

                $fingerprint = $this->messageFingerprint($msg, $id, $address);
                $existing    = $ledger[$fingerprint] ?? null;

                if ($this->isLedgerBlocked($existing)) {
                    $summary['skipped']++;
                    $summary['items'][] = [
                        'id'     => $id,
                        'to'     => $address,
                        'status' => 'skipped',
                        'reason' => 'already_' . ($existing['status'] ?? 'recorded'),
                    ];
                    continue;
                }

                if (!$dryRun) {
                    $ledger[$fingerprint] = [
                        'id'         => $id,
                        'to'         => $address,
                        'subject'    => $subject,
                        'status'     => 'in_flight',
                        'claimed_at' => gmdate('c'),
                    ];
                    $this->writeJsonAtomic($ledgerPath, $ledger);
                }

                try {
                    $draft        = $this->draftReply($id, $msg);
                    $replyBody    = trim($draft);
                    $replySubject = preg_match('/^re:/i', $subject) ? $subject : "Re: {$subject}";

                    if ($replyBody === '') {
                        throw new RuntimeException('Empty reply draft returned by Qwen.');
                    }

                    if ($dryRun) {
                        $summary['dry_run']++;
                        $summary['items'][] = [
                            'id'      => $id,
                            'to'      => $address,
                            'subject' => $replySubject,
                            'status'  => 'dry_run',
                        ];
                        continue;
                    }

                    $this->sendReply($address, $replySubject, $replyBody);

                    $ledger[$fingerprint] = [
                        'id'         => $id,
                        'to'         => $address,
                        'subject'    => $replySubject,
                        'status'     => 'sent',
                        'sent_at'    => gmdate('c'),
                        'updated_at' => gmdate('c'),
                    ];
                    $this->writeJsonAtomic($ledgerPath, $ledger);

                    $summary['sent']++;
                    $summary['items'][] = ['id' => $id, 'to' => $address, 'subject' => $replySubject, 'status' => 'sent'];
                } catch (\Throwable $e) {
                    if (!$dryRun) {
                        $ledger[$fingerprint] = array_merge($ledger[$fingerprint] ?? [], [
                            'status'     => 'failed',
                            'error'      => $e->getMessage(),
                            'updated_at' => gmdate('c'),
                        ]);
                        $this->writeJsonAtomic($ledgerPath, $ledger);
                    }

                    $summary['failed']++;
                    $summary['items'][] = ['id' => $id, 'to' => $address, 'status' => 'failed', 'error' => $e->getMessage()];
                }
            }

            return $summary;
        });
    }

    private function inboxDir(): string
    {
        $root = $this->root();
        $repoInbox = $root . '/storage/himalaya/inbox';
        if (is_dir($repoInbox)) {
            return $repoInbox;
        }
        return $this->storage('himalaya/inbox');
    }

    private function latestSnapshotPath(): ?string
    {
        $dir = $this->inboxDir();
        $files = glob($dir . '/inbox_*.json') ?: [];
        $files = array_values(array_filter($files, 'is_file'));

        if ($files !== []) {
            usort($files, static function (string $a, string $b): int {
                $mtimeCmp = (filemtime($b) ?: 0) <=> (filemtime($a) ?: 0);
                return $mtimeCmp !== 0 ? $mtimeCmp : strcmp(basename($b), basename($a));
            });
            return $files[0];
        }

        $fallback = $dir . '/inbox.json';
        return is_file($fallback) ? $fallback : null;
    }

    private function draftReply(string $id, array $msg): string
    {
        $readResult = $this->callMcp('himalaya', [
            'action'     => 'read',
            'message_id' => $id,
            'folder'     => (string) ($msg['folder'] ?? 'INBOX'),
        ]);

        $rawBody  = $readResult['output'] ?? $msg;
        $bodyText = is_string($rawBody)
            ? $rawBody
            : json_encode($rawBody, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

        $excerpt = function_exists('mb_substr') ? mb_substr($bodyText, 0, 1500) : substr($bodyText, 0, 1500);

        $draftResult = $this->callMcp('qwen', [
            'model'  => self::DEFAULT_MODEL,
            'prompt' => "Write a concise, courteous email reply (plain text only, no subject line):\n{$excerpt}",
        ]);

        $draft = $draftResult['output'] ?? '';
        return is_string($draft) ? $draft : json_encode($draft, JSON_UNESCAPED_UNICODE);
    }

    private function sendReply(string $recipient, string $subject, string $body): void
    {
        $this->callMcp('himalaya', [
            'action'    => 'send',
            'recipient' => $recipient,
            'subject'   => $subject,
            'body'      => $body,
            'message'   => $body,
        ]);
    }

    private function withLedgerLock(callable $callback): mixed
    {
        $dir = $this->inboxDir();
        if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Failed to create directory: {$dir}");
        }

        $ledgerPath = $dir . '/sent_replies.json';
        $lockPath   = $dir . '/sent_replies.lock';
        $lockFp     = fopen($lockPath, 'c+');

        if ($lockFp === false) {
            throw new RuntimeException("Unable to open reply lock file: {$lockPath}");
        }

        try {
            if (!flock($lockFp, LOCK_EX)) {
                throw new RuntimeException("Unable to acquire reply lock: {$lockPath}");
            }
            return $callback($ledgerPath);
        } finally {
            flock($lockFp, LOCK_UN);
            fclose($lockFp);
        }
    }

    private function isLedgerBlocked(mixed $entry): bool
    {
        if (!is_array($entry)) {
            return false;
        }

        $status = (string) ($entry['status'] ?? '');
        if ($status === 'sent') {
            return true;
        }

        if ($status === 'in_flight') {
            $claimedAt = strtotime((string) ($entry['claimed_at'] ?? ''));
            return $claimedAt === false || (time() - $claimedAt) < self::STALE_IN_FLIGHT_SECONDS;
        }

        return false;
    }

    private function extractAddress(string $from): string
    {
        if (preg_match('/<([^>]+@[^>]+)>/', $from, $m)) {
            return strtolower(trim($m[1]));
        }
        $candidate = strtolower(trim($from));
        return filter_var($candidate, FILTER_VALIDATE_EMAIL) ? $candidate : '';
    }

    private function isLoopOrAutomated(array $msg, string $address): bool
    {
        if (preg_match('/^(?:no-?reply|do-?not-?reply|mailer-daemon|postmaster)@/i', $address)) {
            return true;
        }

        $self = strtolower(trim((string) (getenv('HIMALAYA_SELF_ADDRESS') ?: '')));
        if ($self !== '' && $address === $self) {
            return true;
        }

        $headers       = is_array($msg['headers'] ?? null) ? array_change_key_case($msg['headers'], CASE_LOWER) : [];
        $autoSubmitted = strtolower((string) ($headers['auto-submitted'] ?? ''));
        $precedence    = strtolower((string) ($headers['precedence'] ?? ''));

        return ($autoSubmitted !== '' && $autoSubmitted !== 'no')
            || in_array($precedence, ['bulk', 'list', 'junk'], true)
            || !empty($headers['list-id']);
    }

    private function messageFingerprint(array $msg, string $id, string $address): string
    {
        return hash('sha256', implode('|', [
            strtolower(trim((string) ($msg['account'] ?? ''))),
            strtolower(trim((string) ($msg['folder'] ?? 'inbox'))),
            $id,
            $address,
            strtolower(trim((string) ($msg['subject'] ?? ''))),
            trim((string) ($msg['date'] ?? '')),
        ]));
    }

    private function readJsonMap(string $path): array
    {
        if (!is_file($path)) {
            return [];
        }
        $decoded = json_decode((string) file_get_contents($path), true);
        return is_array($decoded) ? $decoded : [];
    }

    private function writeJsonAtomic(string $path, array $data): void
    {
        $tmp  = $path . '.tmp.' . bin2hex(random_bytes(4));
        $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        if (file_put_contents($tmp, $json . PHP_EOL, LOCK_EX) === false || !rename($tmp, $path)) {
            @unlink($tmp);
            throw new RuntimeException("Unable to write JSON atomically: {$path}");
        }
        @chmod($path, 0664);
    }

    private function callMcp(string $tool, array $args): array
    {
        $ch = curl_init($this->mcpEndpoint);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT        => 30,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode(['tool' => $tool, 'args' => $args], JSON_THROW_ON_ERROR),
        ]);
        $raw  = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($raw === false || $code >= 400) {
            throw new RuntimeException("MCP call failed for {$tool} (HTTP {$code})");
        }

        $decoded = json_decode((string) $raw, true);
        if (!is_array($decoded)) {
            throw new RuntimeException("Invalid JSON from MCP for {$tool}");
        }
        if (($decoded['status'] ?? '') === 'error') {
            $msg = (string) ($decoded['error']['message'] ?? $decoded['message'] ?? 'MCP tool error');
            throw new RuntimeException("MCP error for {$tool}: {$msg}");
        }

        return $decoded;
    }
}