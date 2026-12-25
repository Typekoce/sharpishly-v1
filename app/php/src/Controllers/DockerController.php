<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\DockerModel;
use RuntimeException;

final class DockerController extends BaseController
{
    public function containers(): void { $this->run(fn(DockerModel $m) => $m->containers()); }
    public function logs(string $id = ''): void { $this->run(fn(DockerModel $m) => $m->logs($id)); }

    public function action(): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
        }
        $body = json_decode((string) file_get_contents('php://input'), true);
        $this->run(fn(DockerModel $m) => $m->act((string) ($body['action'] ?? ''), (string) ($body['id'] ?? '')));
    }

    private function run(callable $fn): void
    {
        try {
            $data = $fn(new DockerModel());
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 400);
            return;
        }
        $this->json(['ok' => true, 'data' => $data]);
    }
}
