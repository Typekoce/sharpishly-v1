<?php

namespace App\Controllers;

class TransferController extends BaseController
{
    public function index()
    {
        $base = rtrim($this->location->baseDir(), '/');

        $queued = $base . '/storage/audio/queued';
        $processing = $base . '/storage/audio/processing';

        if (!is_dir($queued)) {
            return $this->json(['error' => 'Queue directory not found']);
        }

        if (!is_dir($processing)) {
            mkdir($processing, 0775, true);
        }

        $files = glob($queued . '/*.json');

        if (!$files) {
            return $this->json([]);
        }

        // Process the oldest queued job first
        usort($files, function ($a, $b) {
            return filemtime($a) <=> filemtime($b);
        });

        foreach ($files as $file) {

            $claimed = $processing . '/' . basename($file);

            // Atomically claim the job
            if (!rename($file, $claimed)) {
                continue;
            }

            $data = json_decode(
                file_get_contents($claimed),
                true
            );

            if (!is_array($data)) {
                return $this->json([
                    'error' => 'Invalid job JSON',
                    'file' => basename($claimed)
                ]);
            }

            return $this->json($data);
        }

        return $this->json([]);
    }
}