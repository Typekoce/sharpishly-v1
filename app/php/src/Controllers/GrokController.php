<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\GrokModel;

class GrokController extends BaseController
{
    private GrokModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new GrokModel();
    }

    public function ask(): void
    {
        $input = $this->postInput();

        if ($input['title'] === '') {
            $input['title'] = $input['description'];
        }
        $input['title'] = mb_substr($input['title'], 0, 255);
        $description = mb_substr($input['description'], 0, 2000);
        $this->requireTitle($input['title']);

        $this->respond(function () use ($input, $description) {
            $pref = $input['pref'] ?? '';
            $rawStatus = strtolower($input['status']);
            $allowedStatuses = ['pending', 'completed', 'error'];

            $status = in_array($rawStatus, $allowedStatuses, true)
                ? $rawStatus
                : ($pref !== '' ? 'completed' : 'pending');

            $record = $this->model->saveRecord([
                'title'       => $input['title'],
                'description' => $description,
                'pref'        => $pref,
                'status'      => $status,
            ]);

            return ['record' => $record];
        }, 'Unable to save record.');
    }

    public function index(): void
    {
        $this->read();
    }

    public function create(): void
    {
        $debug = FALSE;

        if($debug){

    
            $conditions = array(
                    'title'       => 'Test title',
                    'description' => 'Description',
                    'pref'        =>  'Test pref',
                    'status'      => 'pending',
            );

            $rs = $this->model->update('grok',$conditions);

            $this->json(['result' => $rs]);

        } else {

            $input = $this->postInput();
            $this->requireTitle($input['title']);

            $this->respond(function () use ($input) {
                $record = $this->model->saveRecord([
                    'title'       => $input['title'],
                    'description' => $input['description'],
                    'pref'        => $input['pref'],
                    'status'      => $input['status'] !== '' ? $input['status'] : 'pending',
                ]);

                return ['record' => $record];
            }, 'Unable to create record.');

        }
    }

    public function read(): void
    {
        $id = isset($_GET['id']) ? (int) $_GET['id'] : null;

        $this->respond(function () use ($id) {
            return ['records' => $this->model->list($id)];
        }, 'Unable to fetch records.');
    }

    public function update(): void
    {
        $input = $this->postInput();
        $this->requireId($input['id']);
        $this->requireTitle($input['title']);

        $this->respond(function () use ($input) {
            $record = $this->model->saveRecord([
                'id'          => $input['id'],
                'title'       => $input['title'],
                'description' => $input['description'],
                'pref'        => $input['pref'],
            ]);

            return ['record' => $record];
        }, 'Unable to update record.');
    }

    public function delete(): void
    {
        $input = $this->postInput();
        $id = $input['id'] > 0 ? $input['id'] : (int) ($_GET['id'] ?? 0);
        $this->requireId($id);

        $this->respond(function () use ($id) {
            return [
                'deleted' => $this->model->deleteRecord($id),
                'id'      => $id,
            ];
        }, 'Unable to delete record.');
    }

    private function postInput(): array
    {
        $data = $this->getPost();
        $pref = trim((string) ($data['pref'] ?? ''));

        return [
            'id'          => (int) ($data['id'] ?? 0),
            'title'       => trim((string) ($data['title'] ?? '')),
            'description' => trim((string) ($data['description'] ?? '')),
            'pref'        => $pref !== '' ? $pref : null,
            'status'      => trim((string) ($data['status'] ?? '')),
        ];
    }

    private function requireId(int $id): void
    {
        if ($id <= 0) {
            $this->json(['success' => false, 'error' => 'Valid ID is required.'], 422);
        }
    }

    private function requireTitle(string $title): void
    {
        if ($title === '') {
            $this->json(['success' => false, 'error' => 'Title is required.'], 422);
        }
    }

    private function respond(callable $fn, string $errorMsg): void
    {
        try {
            $this->json(array_merge(['success' => true], $fn()));
        } catch (\Throwable $e) {
            $this->logger->error($e->getMessage());
            $this->json(['success' => false, 'error' => $errorMsg], 500);
        }
    }
}