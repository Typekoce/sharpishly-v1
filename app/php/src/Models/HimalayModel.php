<?php

declare(strict_types=1);

namespace App\Models;

use RuntimeException;

class HimalayaModel extends BaseModel
{
    private string $mcpEndpoint;

    public function __construct()
    {
        parent::__construct();
        $this->mcpEndpoint = getenv('MCP_EXECUTE_URL') ?: 'http://127.0.0.1:8000/mcp/execute';
    }

    public function readInboxJson(): array
    {
        $path = $this->storage('himalaya/inbox') . '/inbox.json';
        if (!is_file($path)) {
            return [];
        }

        $decoded = json_decode((string) file_get_contents($path), true);
        return is_array($decoded['inbox'] ?? null) ? $decoded['inbox'] : [];
    }

    public function processInboxQueue(): array
    {
        $messages = $this->readInboxJson();
        $queued = [];

        foreach ($messages as $msg) {
            $id = (string) ($msg['id'] ?? $msg['uid'] ?? '');
            if ($id === '') {
                continue;
            }

            $job = [
                'id'         => $id,
                'from'       => (string) ($msg['from'] ?? ''),
                'subject'    => (string) ($msg['subject'] ?? '(no subject)'),
                'queued_at'  => gmdate('c'),
                'status'     => 'queued',
            ];

            $this->enqueueJob('himalaya_inbox', $id, $job);

            $readResult = $this->callMcp('himalaya', [
                'action'     => 'read',
                'message_id' => $id,
                'folder'     => 'INBOX',
            ]);

            $bodyText = is_string($readResult['output'] ?? null)
                ? $readResult['output']
                : json_encode($readResult['output'] ?? $msg, JSON_UNESCAPED_UNICODE);

            $draftReply = $this->callMcp('qwen', [
                'model'  => 'qwen2.5:0.5b',
                'prompt' => "Draft a concise, courteous reply to this email:\n" . mb_substr((string) $bodyText, 0, 1500),
            ]);

            $exportPath = $this->writeMessageJs($id, [
                'message' => $msg,
                'body'    => $bodyText,
                'draft'   => $draftReply['output'] ?? null,
            ]);

            $job['export_js'] = $exportPath;
            $job['status'] = 'drafted_for_review';
            $this->moveJob('himalaya_inbox', $id, 'completed', $job);
            $queued[] = $job;
        }

        return $queued;
    }

    private function writeMessageJs(string $id, array $payload): string
    {
        $dir = $this->storage('himalaya/exports');
        $this->ensureDir($dir);

        $safeId = preg_replace('/[^A-Za-z0-9_-]/', '_', $id) ?: 'msg';
        $file = $dir . '/' . $safeId . '.js';
        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);

        file_put_contents($file, "window.HIMALAYA_MESSAGES = window.HIMALAYA_MESSAGES || {};\nwindow.HIMALAYA_MESSAGES[" . json_encode($safeId) . "] = {$json};\n", LOCK_EX);
        return $file;
    }

    private function enqueueJob(string $queue, string $id, array $job): void
    {
        $dir = $this->storage("queues/{$queue}/waiting");
        $this->ensureDir($dir);
        $safeId = preg_replace('/[^A-Za-z0-9_-]/', '_', $id) ?: 'job';
        file_put_contents($dir . '/' . $safeId . '.json', json_encode($job, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), LOCK_EX);
    }

    private function moveJob(string $queue, string $id, string $bucket, array $job): void
    {
        $safeId = preg_replace('/[^A-Za-z0-9_-]/', '_', $id) ?: 'job';
        $waiting = $this->storage("queues/{$queue}/waiting/{$safeId}.json");
        $destDir = $this->storage("queues/{$queue}/{$bucket}");
        $this->ensureDir($destDir);
        file_put_contents($destDir . '/' . $safeId . '.json', json_encode($job, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), LOCK_EX);
        @unlink($waiting);
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Failed to create directory: {$dir}");
        }
    }

    private function callMcp(string $tool, array $args): array
    {
        $ch = curl_init($this->mcpEndpoint);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_TIMEOUT        => 30,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS     => json_encode(['tool' => $tool, 'args' => $args], JSON_THROW_ON_ERROR),
        ]);
        $raw = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($raw === false || $code >= 400) {
            throw new RuntimeException("MCP call failed for {$tool} (HTTP {$code})");
        }

        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }
}
