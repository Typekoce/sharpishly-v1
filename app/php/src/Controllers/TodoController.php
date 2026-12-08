<?php

namespace App\Controllers;

use App\Models\TodoModel;

class TodoController extends BaseController {

    public function index(){

        $this->json([
            'class'  => __CLASS__,
            'method' => __FUNCTION__,
            'file'   => __FILE__
        ]);
    }

    public function create(): void
    {
        $data = $this->getPost();

        $title = trim((string) ($data['title'] ?? ''));
        $description = trim((string) ($data['description'] ?? ''));
        $pref = trim((string) ($data['pref'] ?? ''));

        if ($title === '') {
            $this->json([
                'success' => false,
                'error'   => 'Title is required.'
            ], 422);
        }

        if (mb_strlen($title) > 255) {
            $this->json([
                'success' => false,
                'error'   => 'Title must be 255 characters or fewer.'
            ], 422);
        }

        $model = new TodoModel();

        try {
            $save = [
                'title' => $title,
                'description' => $description,
                'source_id' => 1,
                'pref'  => $pref
            ];

            $record = $model->createTodo($save);

            $this->json([
                'success' => true,
                'record'  => $record
            ]);
        } catch (\Throwable $e) {
            $this->logger->error($e->getMessage());

            $this->json([
                'success' => false,
                'error'   => 'Unable to create record.'
            ], 500);
        }
    }

    public function read(): void
    {
        $m = new TodoModel;
        $r = $m->readTodo();

        $this->json([
            'class'   => __CLASS__,
            'method'  => __FUNCTION__,
            'file'    => __FILE__,
            'records' => $r
        ]);
    }

    public function update(): void
    {
        $data = $this->getPost();

        $id = filter_var($data['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        $title = trim((string) ($data['title'] ?? ''));
        $description = trim((string) ($data['description'] ?? ''));
        $pref = trim((string) ($data['pref'] ?? ''));

        if ($id === false || $id === null) {
            $this->json([
                'success' => false,
                'error'   => 'Valid record ID is required.'
            ], 422);
        }

        if ($title === '') {
            $this->json([
                'success' => false,
                'error'   => 'Title is required.'
            ], 422);
        }

        if (mb_strlen($title) > 255) {
            $this->json([
                'success' => false,
                'error'   => 'Title must be 255 characters or fewer.'
            ], 422);
        }

        $model = new TodoModel();

        try {
            $updateData = [
                'id'          => $id,
                'title'       => $title,
                'description' => $description,
                'pref'        => $pref
            ];

            $record = $model->updateTodo($updateData);

            if (is_array($record) && !empty($record['error'])) {
                $this->json([
                    'success' => false,
                    'error'   => $record['message'] ?? 'Unable to update record.'
                ], 500);
            }

            $this->json([
                'success' => true,
                'record'  => $record
            ]);
        } catch (\Throwable $e) {
            $this->logger->error($e->getMessage());

            $this->json([
                'success' => false,
                'error'   => 'Unable to update record.'
            ], 500);
        }
    }

    public function delete(){

        $this->json([
            'class'  => __CLASS__,
            'method' => __FUNCTION__,
            'file'   => __FILE__
        ]);
    }
}
// ```[cite: 4, 9]

// Would you also like to see the full updated `TodoModel.php` alongside this?