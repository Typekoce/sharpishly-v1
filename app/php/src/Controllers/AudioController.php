<?php

namespace App\Controllers;

class AudioController extends BaseController
{
    private const SUBDIRS = [
        'queued',
        'processing',
        'completed',
        'failed',
        'output',
        'logs',
    ];

    private const STATUS_FOLDERS = [
        'processing' => 'processing',
        'queued'     => 'queued',
        'completed'  => 'completed',
        'failed'     => 'failed',
    ];

    private string $audioDir;

    public function __construct()
    {
        if (method_exists($this, '__parentConstruct')) {
            parent::__construct();
        } elseif (method_exists(parent::class, '__construct')) {
            parent::__construct();
        }

        $root = $this->resolveProjectRoot();
        $this->audioDir = rtrim($root, '/') . '/storage/audio';

        $this->ensureDirs();
    }

    private function resolveProjectRoot(): string
    {
        // Prefer the application-defined project root when available.
        if (isset($this->location) && method_exists($this->location, 'baseDir')) {
            $baseDir = $this->location->baseDir();

            if (is_string($baseDir) && $baseDir !== '') {
                return rtrim($baseDir, '/');
            }
        }

        // AudioController.php:
        // <project>/app/php/src/Controllers/AudioController.php
        //
        // dirname levels:
        // 1: <project>/app/php/src
        // 2: <project>/app/php
        // 3: <project>/app
        // 4: <project>
        return dirname(__DIR__, 4);
    }

    private function ensureDirs(): void
    {
        foreach (self::SUBDIRS as $dir) {
            $path = $this->audioDir . '/' . $dir;

            if (is_dir($path)) {
                continue;
            }

            if (!@mkdir($path, 0775, true) && !is_dir($path)) {
                if (isset($this->logger) && method_exists($this->logger, 'error')) {
                    $this->logger->error(
                        "AudioController: unable to create directory {$path}"
                    );
                } else {
                    error_log("AudioController: unable to create directory {$path}");
                }
            }
        }
    }

    private function sanitizeJobId(string $jobId): string
    {
        $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', basename($jobId));

        return is_string($clean) ? $clean : '';
    }

    private function jobFilePath(string $folder, string $jobId): string
    {
        return $this->audioDir . '/' . $folder . '/' . $jobId . '.json';
    }

    public function enqueue(): void
    {
        $in = $this->getPost();
        $docUrl = trim((string) ($in['doc_url'] ?? ''));
        $mode = (($in['mode'] ?? 'full') === 'summary') ? 'summary' : 'full';

        if (
            !filter_var($docUrl, FILTER_VALIDATE_URL)
            || !preg_match('#^https?://#i', $docUrl)
        ) {
            $this->json([
                'success' => false,
                'error' => 'Invalid document URL.',
            ], 422);
        }

        $jobId = 'audio_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4));

        $job = [
            'job_id' => $jobId,
            'doc_url' => $docUrl,
            'mode' => $mode,
            'target' => 'maxie',
            'status' => 'queued',
            'created_at' => date('c'),
        ];

        $queuedFile = $this->jobFilePath('queued', $jobId);

        $written = file_put_contents(
            $queuedFile,
            json_encode(
                $job,
                JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES
            ),
            LOCK_EX
        );

        if ($written === false) {
            $this->json([
                'success' => false,
                'error' => 'Failed to queue audio job.',
            ], 500);
        }

        $this->json([
            'success' => true,
            'job_id' => $jobId,
            'job' => $job,
        ], 202);
    }

    public function status(): void
    {
        $jobs = [];

        foreach (self::STATUS_FOLDERS as $folder => $statusLabel) {
            $pattern = $this->audioDir . '/' . $folder . '/*.json';
            $files = glob($pattern) ?: [];

            foreach ($files as $file) {
                $contents = file_get_contents($file);

                if ($contents === false) {
                    continue;
                }

                $item = json_decode($contents, true);

                if (!is_array($item)) {
                    continue;
                }

                $jobId = $this->sanitizeJobId(
                    (string) ($item['job_id'] ?? '')
                );

                if ($jobId === '') {
                    continue;
                }

                $wavPath = $this->audioDir . '/output/' . $jobId . '.wav';

                $item['job_id'] = $jobId;
                $item['status'] = $statusLabel;
                $item['download_url'] = (
                    $statusLabel === 'completed'
                    && is_file($wavPath)
                    && is_readable($wavPath)
                )
                    ? '/php/audio/download/' . urlencode($jobId)
                    : null;

                $jobs[] = $item;
            }
        }

        usort(
            $jobs,
            static fn(array $a, array $b): int => strcmp(
                (string) ($b['created_at'] ?? ''),
                (string) ($a['created_at'] ?? '')
            )
        );

        $this->json([
            'success' => true,
            'jobs' => array_slice($jobs, 0, 25),
        ]);
    }

    public function download(string $jobId = ''): void
    {
        $cleanId = $this->sanitizeJobId($jobId);
        $filePath = $this->audioDir . '/output/' . $cleanId . '.wav';

        if ($cleanId === '' || !is_file($filePath) || !is_readable($filePath)) {
            http_response_code(404);
            header('Content-Type: text/plain; charset=utf-8');
            echo 'Audio file not found.';
            exit;
        }

        $fileSize = filesize($filePath);

        if ($fileSize === false) {
            http_response_code(500);
            header('Content-Type: text/plain; charset=utf-8');
            echo 'Unable to read audio file.';
            exit;
        }

        header('Content-Type: audio/wav');
        header('Content-Disposition: attachment; filename="' . $cleanId . '.wav"');
        header('Content-Length: ' . $fileSize);
        header('Cache-Control: no-store');

        readfile($filePath);
        exit;
    }
}