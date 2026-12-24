<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\ToolBuilderModel;

abstract class ApiController extends BaseController
{

    public function index(string $id = ''): void
    {
        $conditions = [
            'service'  => 'github',
            'endpoint' => 'repos/sharpishly/sharpishly',
            'method'   => 'GET',
        ];

        try {
            $model = new ApiModel();
            $result = $model->find($conditions);
        } catch (Throwable $e) {
            error_log((string) $e);
            http_response_code(500);

            $this->json([
                'id'    => $id,
                'error' => 'Unable to complete the API request.',
            ]);

            return;
        }

        $this->json([
            'id'     => $id,
            'result' => $result,
        ]);
    }

    protected function handleIndex(ToolBuilderModel $model): void
    {
        $this->requireMethod('GET');

        $this->respond(200, [
            'ok'        => true,
            'extension' => $model->extension(),
            'templates' => $model->templates(),
            'tools'     => $model->listBuilt(),
        ]);
    }

    protected function handleShow(ToolBuilderModel $model): void
    {
        $this->requireMethod('GET');

        $name = (string) ($this->query('name') ?? '');
        $tool = $model->readTool($name);

        if ($tool === null) {
            $this->respond(404, ['ok' => false, 'error' => 'Tool not found']);
            return;
        }

        $this->respond(200, ['ok' => true, 'tool' => $tool]);
    }

    protected function handleBuild(ToolBuilderModel $model): void
    {
        $this->requireMethod('POST');

        $result = $model->build($this->jsonBody());
        if (!($result['ok'] ?? false)) {
            $this->respond(422, $result);
            return;
        }

        $this->respond(201, $result);
    }

    protected function handleValidate(ToolBuilderModel $model): void
    {
        $this->requireMethod('POST');

        $payload = $this->jsonBody();
        $name    = (string) ($payload['name'] ?? '');
        $check   = $model->validateSyntax($name);

        $status = ($check['ok'] ?? false) ? 200 : 422;
        $this->respond($status, $check);
    }

    protected function handleDelete(ToolBuilderModel $model): void
    {
        $this->requireMethod('POST');

        $payload = $this->jsonBody();
        $name    = (string) ($payload['name'] ?? '');

        if (!$model->deleteTool($name)) {
            $this->respond(404, ['ok' => false, 'error' => 'Tool not found or invalid name']);
            return;
        }

        $this->respond(200, ['ok' => true, 'deleted' => $name]);
    }

    protected function requireMethod(string $expected): void
    {
        $actual = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        if ($actual !== strtoupper($expected)) {
            $this->respond(405, ['ok' => false, 'error' => 'Method not allowed']);
            exit;
        }
    }

    /** @return array<string, mixed> */
    protected function jsonBody(): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }

        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            $this->respond(400, ['ok' => false, 'error' => 'Invalid JSON payload']);
            exit;
        }

        return $decoded;
    }

    /** @param array<string, mixed> $data */
    protected function respond(int $status, array $data): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    }
}