<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\GrokModel;
use App\Services\InboxToJson;

class GrokController extends BaseController
{
    private GrokModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new GrokModel();
    }

    public function inbox(): void
    {
        $table = $this->postedTable();

        if ($table === '') {
            $this->json(['success' => false, 'error' => 'Table is required.'], 422);
            return;
        }

        $rows = (new InboxToJson())->parseTable($this->stripMarkdownLinks($table));

        $this->json([
            'success' => true,
            'method'  => __FUNCTION__,
            'count'   => count($rows),
            'inbox'   => $rows,
        ]);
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
            // If the answer holds a Himalaya table, convert it to JSON in `pref`
            // and persist a snapshot to storage/himalaya/inbox/inbox.json for HimalayaController.
            $pref = $this->inboxPrefToJson((string) ($input['pref'] ?? ''));

            $this->saveInboxJson($pref);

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
private function saveInboxJson(string $pref): void
{
    $decoded = json_decode($pref, true);
    if (!is_array($decoded) || !isset($decoded['inbox'])) {
        if ($pref !== '') {
            $this->logger->warning('Skipped saving inbox snapshot: pref did not decode to an inbox JSON object.');
        }
        return;
    }

    $rootDir = defined('PROJECT_ROOT') ? PROJECT_ROOT : dirname(__DIR__, 3);
    $storageDir = $rootDir . '/storage/himalaya/inbox';
    $timestamp = gmdate('Y_m_d_H_i_s');
    $target = $storageDir . "/inbox_{$timestamp}.json";
    $tmp = null;

    try {
        if (!is_dir($storageDir) && !mkdir($storageDir, 0775, true) && !is_dir($storageDir)) {
            throw new \RuntimeException("Unable to create inbox storage directory: {$storageDir}");
        }

        // Avoid collisions if two requests land within the same second.
        if (file_exists($target)) {
            $suffix = 1;
            do {
                $candidate = $storageDir . "/inbox_{$timestamp}_{$suffix}.json";
                $suffix++;
            } while (file_exists($candidate));
            $target = $candidate;
        }

        $json = json_encode(
            $decoded,
            JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR
        );

        $tmp = $target . '.tmp.' . bin2hex(random_bytes(4));

        if (file_put_contents($tmp, $json . PHP_EOL, LOCK_EX) === false) {
            throw new \RuntimeException("Unable to write temp inbox JSON: {$tmp}");
        }

        @chmod($tmp, 0664);

        if (!rename($tmp, $target)) {
            throw new \RuntimeException("Unable to move inbox JSON to: {$target}");
        }
    } catch (\Throwable $e) {
        if ($tmp !== null && is_file($tmp)) {
            @unlink($tmp);
        }
        throw new \RuntimeException('Failed saving inbox JSON: ' . $e->getMessage(), 0, $e);
    }
}

    public function index(): void
    {
        $this->read();
    }

    public function create(): void
    {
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

    /**
     * If $pref contains a Himalaya box-drawing table, return it converted to JSON
     * ({count, inbox}); otherwise (or on any failure) return $pref unchanged.
     */
    private function inboxPrefToJson(string $pref): string
    {
        if (
            $pref === ''
            || !preg_match('/┌[\s\S]*?┘/u', $pref, $m)
            || (!str_contains($m[0], '┆') && !str_contains($m[0], '│'))
        ) {
            return $pref;
        }

        try {
            $converter = new InboxToJson();
            $table     = $this->stripMarkdownLinks($m[0]);

            if ($converter->parseTable($table) === []) {
                return $pref;
            }

            return $converter->toJson($table);
        } catch (\Throwable $e) {
            $this->logger->error('Inbox JSON conversion failed: ' . $e->getMessage());
            return $pref;
        }
    }

    private function postedTable(): string
    {
        $table = trim((string) ($this->getPost()['table'] ?? ''));
        if ($table !== '') {
            return $table;
        }

        // Fallback: JSON request body
        $body = json_decode((string) file_get_contents('php://input'), true);
        return is_array($body) ? trim((string) ($body['table'] ?? '')) : '';
    }

    private function stripMarkdownLinks(string $text): string
    {
        return (string) preg_replace('/\[([^\]]*)\]\((?:mailto:)?[^)]*\)/', '$1', $text);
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