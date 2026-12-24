<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\TypescriptToolModel;

final class TypescriptController extends BaseController
{
    private TypescriptToolModel $tools;

    public function __construct(?TypescriptToolModel $tools = null)
    {
        parent::__construct();
        $this->tools = $tools ?? new TypescriptToolModel();
    }

    /**
     * GET /api/typescript/tools
     */
    public function index(): void
    {
        $this->requireMethod('GET');

        $this->respond(200, [
            'ok' => true,
            'templates' => $this->tools->templates(),
            'tools' => $this->tools->listBuilt(),
        ]);
    }

    /**
     * GET /api/typescript/tools/show?name=my_tool
     */
    public function show(): void
    {
        $this->requireMethod('GET');

        $name = (string) ($this->query('name') ?? '');
        $tool = $this->tools->read($name);

        if ($tool === null) {
            $this->respond(404, ['ok' => false, 'error' => 'Tool not found']);
            return;
        }

        $this->respond(200, ['ok' => true, 'tool' => $tool]);
    }

    /**
     * POST /api/typescript/tools/build
     * Body: { "name": "fetch_ticket", "template": "http_tool", "description": "...", "params": [...] }
     */
    public function build(): void
    {
        $this->requireMethod('POST');
        $payload = $this->jsonBody();

        $result = $this->tools->build($payload);
        if (!$result['ok']) {
            $this->respond(422, $result);
            return;
        }

        $this->respond(201, $result);
    }

    /**
     * POST /api/typescript/tools/validate
     * Body: { "name": "fetch_ticket" }
     */
    public function validate(): void
    {
        $this->requireMethod('POST');
        $payload = $this->jsonBody();

        $name = (string) ($payload['name'] ?? '');
        $check = $this->tools->validateSyntax($name);

        $status = $check['ok'] ? 200 : 422;
        $this->respond($status, $check);
    }

    /**
     * POST /api/typescript/tools/delete
     * Body: { "name": "fetch_ticket" }
     */
    public function delete(): void
    {
        $this->requireMethod('POST');
        $payload = $this->jsonBody();

        $name = (string) ($payload['name'] ?? '');
        if (!$this->tools->delete($name)) {
            $this->respond(404, ['ok' => false, 'error' => 'Tool not found or invalid name']);
            return;
        }

        $this->respond(200, ['ok' => true, 'deleted' => $name]);
    }

    // --- DRY Controller Helpers ---

    private function requireMethod(string $expected): void
    {
        $actual = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        if ($actual !== strtoupper($expected)) {
            $this->respond(405, ['ok' => false, 'error' => 'Method not allowed']);
            exit;
        }
    }

    /** @return array<string, mixed> */
    private function jsonBody(): array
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
    private function respond(int $status, array $data): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    }
}
