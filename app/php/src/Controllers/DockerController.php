<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\DockerModel;
use RuntimeException;

final class DockerController extends BaseController
{
    public function containers(): void { $this->run(fn(DockerModel $m) => $m->containers()); }
    public function logs(string $id = ''): void { $this->run(fn(DockerModel $m) => $m->logs($id)); }
    public function commands(): void { $this->run(fn(DockerModel $m) => $m->commands()); }
    public function action(): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
        }
        $body = json_decode((string) file_get_contents('php://input'), true);
        $action = (string) ($body['action'] ?? '');
        $this->run(fn(DockerModel $m) => match ($action) {
            'test'    => $m->runTest(),
            'command' => $m->command((string) ($body['command'] ?? '')),
            default   => $m->act($action, (string) ($body['id'] ?? '')),
        });
    }

    private function run(callable $fn): void
    {
        // Only the accounts listed in DOCKER_ADMIN_USER_IDS may use Docker.
        $admins = array_filter(array_map('intval', explode(',', DockerModel::setting('DOCKER_ADMIN_USER_IDS'))));
        if (!in_array((int) ($_SESSION['auth_user_id'] ?? 0), $admins, true)) {
            $this->json(['ok' => false, 'error' => 'Sign in with a Docker admin account.'], 403);
        }
        session_write_close();

        try {
            $data = $fn(new DockerModel());
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 400);
            return;
        }
        $this->json(['ok' => true, 'data' => $data]);
    }
}
