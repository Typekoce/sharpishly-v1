<?php

namespace App\Controllers;

use App\Models\HcmModel;

class HcmController extends BaseController
{
    private HcmModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new HcmModel();
    }

    public function index(): void
    {
        $this->json([
            'success' => true,
            ...$this->model->bootstrap(),
        ]);
    }

    public function read(): void
    {
        $this->json([
            'success' => true,
            'records' => $this->model->readRecords(),
        ]);
    }

    public function create(): void
    {
        $this->saveRecord();
    }

    public function update(): void
    {
        $this->saveRecord();
    }

    private function saveRecord(): void
    {
        $data = $this->getPost();
        $res  = $this->model->upsertRecord($data);

        if (!empty($res['error'])) {
            $this->json(['success' => false, 'error' => $res['message'] ?? 'Save failed.'], 422);
        }

        $this->json([
            'success' => true,
            'records' => $this->model->readRecords(),
        ]);
    }

    public function sync(): void
    {
        $data    = $this->getPost();
        $source  = trim((string) ($data['source'] ?? 'HCM-Sync'));
        $payload = (string) ($data['payload'] ?? '');

        $result = $this->model->validateAndLogPayload($source, $payload);
        $this->json(['success' => true, ...$result]);
    }

    public function triage(): void
    {
        $data       = $this->getPost();
        $workerCode = trim((string) ($data['workerId'] ?? 'WRK-1001'));
        $prompt     = trim((string) ($data['prompt'] ?? ''));

        if ($prompt === '') {
            $this->json(['success' => false, 'error' => 'Prompt is required.'], 422);
        }

        $this->json([
            'success' => true,
            'triage'  => $this->model->triagePrompt($workerCode, $prompt),
        ]);
    }

    public function bookmark(): void
    {
        $data = $this->getPost();
        $code = trim((string) ($data['record_code'] ?? ''));
        $res  = $this->model->toggleBookmark($code);

        if (!empty($res['error'])) {
            $this->json(['success' => false, 'error' => $res['message'] ?? 'Bookmark failed.'], 422);
        }

        $this->json(['success' => true, 'records' => $this->model->readRecords()]);
    }

    public function seed(): void
    {
        $this->model->seedDefaults();
        $this->json(['success' => true, ...$this->model->bootstrap()]);
    }
}