<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\HimalayaModel;

class HimalayaController extends BaseController
{
    private HimalayaModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new HimalayaModel();
    }

    public function create(): void
    {
        $this->json(['success' => false, 'error' => 'Use MCP server for email creation/sending.'], 405);
    }

    public function read(): void
    {
        $this->json(['success' => true, 'inbox' => $this->model->readInboxJson()]);
    }

    public function update(): void
    {
        $this->json(['success' => false, 'error' => 'Use MCP server for email updates.'], 405);
    }

    public function delete(): void
    {
        $this->json(['success' => false, 'error' => 'Use MCP server for email deletion.'], 405);
    }

    public function inbox(): void
    {
        try {
            $batch = $this->model->processInboxQueue();
            $this->json([
                'success' => true,
                'count'   => count($batch),
                'queued'  => $batch,
            ]);
        } catch (\Throwable $e) {
            $this->logger->error('HimalayaController::inbox failed: ' . $e->getMessage());
            $this->json(['success' => false, 'error' => 'Unable to process inbox queue.'], 500);
        }
    }
}