<?php

namespace App\Controllers;

class TransferController extends BaseController
{
    private const STALE_SECONDS = 3600; // 1 hour

    private function audioDirectory(): string
    {
        return rtrim($this->location->baseDir(), '/') . '/storage/audio';
    }

    private function ensureDirectory(string $directory): bool
    {
        if (is_dir($directory)) {
            return true;
        }

        return mkdir($directory, 0775, true);
    }

    private function writeJson(string $file, array $data): bool
    {
        $temporary = $file . '.' . uniqid('', true) . '.tmp';

        $json = json_encode(
            $data,
            JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES
        );

        if ($json === false) {
            return false;
        }

        if (file_put_contents($temporary, $json, LOCK_EX) === false) {
            return false;
        }

        return rename($temporary, $file);
    }

    /**
     * Recover jobs abandoned in processing.
     */
    private function recoverStaleJobs(): void
    {
        $base = $this->audioDirectory();

        $processing = $base . '/processing';
        $queued = $base . '/queued';

        $this->ensureDirectory($processing);
        $this->ensureDirectory($queued);

        foreach (glob($processing . '/*.json') ?: [] as $file) {

            if (filemtime($file) > time() - self::STALE_SECONDS) {
                continue;
            }

            $job = json_decode(file_get_contents($file), true);

            if (!is_array($job)) {
                continue;
            }

            $job['status'] = 'queued';
            $job['recovered_at'] = date('c');
            $job['recovery_reason'] = 'Stale processing job';

            $recovered = $queued . '/' . basename($file);

            if ($this->writeJson($file, $job)) {
                rename($file, $recovered);
            }
        }
    }

    /**
     * Return and claim the next queued job.
     */
    public function index()
    {
        $base = $this->audioDirectory();

        $queued = $base . '/queued';
        $processing = $base . '/processing';

        $this->ensureDirectory($queued);
        $this->ensureDirectory($processing);

        $this->recoverStaleJobs();

        $files = glob($queued . '/*.json') ?: [];

        if (empty($files)) {
            return $this->json([]);
        }

        // Oldest job first.
        usort($files, function ($a, $b) {
            return filemtime($a) <=> filemtime($b);
        });

        foreach ($files as $file) {

            $claimed = $processing . '/' . basename($file);

            // Atomically claim the job.
            if (!rename($file, $claimed)) {
                continue;
            }

            $job = json_decode(file_get_contents($claimed), true);

            if (!is_array($job)) {
                rename($claimed, $base . '/failed/' . basename($claimed));
                continue;
            }

            $job['status'] = 'processing';
            $job['claimed_at'] = date('c');

            if (!$this->writeJson($claimed, $job)) {
                rename($claimed, $file);
                continue;
            }

            return $this->json($job);
        }

        return $this->json([]);
    }

    /**
     * Receive completion or failure reports from the worker.
     */
    public function status()
    {
        $payload = json_decode(
            file_get_contents('php://input'),
            true
        );

        if (!is_array($payload)) {
            return $this->json([
                'error' => 'Invalid JSON payload'
            ]);
        }

        $jobId = $payload['job_id'] ?? '';

        if (!preg_match('/^[a-zA-Z0-9_-]+$/', $jobId)) {
            return $this->json([
                'error' => 'Invalid job ID'
            ]);
        }

        $status = $payload['status'] ?? '';

        if (!in_array($status, ['completed', 'failed'], true)) {
            return $this->json([
                'error' => 'Invalid job status'
            ]);
        }

        $base = $this->audioDirectory();

        $processing = $base . '/processing';
        $destination = $base . '/' . $status;

        $this->ensureDirectory($processing);
        $this->ensureDirectory($destination);

        $file = $processing . '/' . $jobId . '.json';

        if (!is_file($file)) {
            return $this->json([
                'error' => 'Processing job not found',
                'job_id' => $jobId
            ]);
        }

        $job = json_decode(file_get_contents($file), true);

        if (!is_array($job)) {
            return $this->json([
                'error' => 'Invalid job file'
            ]);
        }

        $job['status'] = $status;
        $job['updated_at'] = date('c');

        if ($status === 'completed') {
            $job['completed_at'] = date('c');
        }

        if ($status === 'failed') {
            $job['failed_at'] = date('c');
            $job['error'] = $payload['error'] ?? 'Unknown error';
        }

        // Preserve additional fields supplied by the worker.
        foreach ($payload as $key => $value) {
            if (!in_array($key, ['job_id', 'status'], true)) {
                $job[$key] = $value;
            }
        }

        if (!$this->writeJson($file, $job)) {
            return $this->json([
                'error' => 'Could not update job'
            ]);
        }

        $target = $destination . '/' . $jobId . '.json';

        if (!rename($file, $target)) {
            return $this->json([
                'error' => 'Could not archive job'
            ]);
        }

        return $this->json([
            'success' => true,
            'job_id' => $jobId,
            'status' => $status
        ]);
    }
}