<?php

namespace App\Controllers;

use App\Services\dBug;

class ContainersController extends BaseController
{
    public function index(): void
    {
        $tsDir = rtrim($this->location->baseDir(), '/') . '/app/php/storage/ts-tools';
        $files = [];

        if (is_dir($tsDir)) {
            $entries = scandir($tsDir);
            if ($entries !== false) {
                foreach ($entries as $entry) {
                    if ($entry === '.' || $entry === '..') {
                        continue;
                    }
                    $fullPath = $tsDir . '/' . $entry;
                    if (is_file($fullPath)) {
                        $files[] = [
                            'name' => $entry,
                            'size' => filesize($fullPath),
                            'modified' => filemtime($fullPath),
                        ];
                    }
                }
            }
        }

        $this->json([
            'ok' => is_dir($tsDir),
            'directory' => $tsDir,
            'files' => $files,
        ]);
    }
}