<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\DockerModel;
use App\Models\TypescriptToolModel;

final class TypescriptController extends ToolController
{
    public function __construct()
    {
        parent::__construct();
        $this->model = new TypescriptToolModel();
    }


public function checkBuilder(): void
{
    $this->json($this->model->checkBuilder());
}

public function buildAll(): void
{
    set_time_limit(120);
    $res = $this->model->buildAll();
    $this->json($res, $res['ok'] ? 200 : 422);
}
    public function deploy(): void
    {
        if (DockerModel::setting('DOCKER_MODULE_ENABLED') !== '1') {
            $this->json(['ok' => false, 'error' => 'Docker module is disabled'], 400);
            return;
        }

        $admins = array_filter(array_map('intval', explode(',', DockerModel::setting('DOCKER_ADMIN_USER_IDS'))));
        if (!in_array((int) ($_SESSION['auth_user_id'] ?? 0), $admins, true)) {
            $this->json(['ok' => false, 'error' => 'Sign in with a Docker admin account.'], 403);
            return;
        }

        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }

        $in = json_decode((string) file_get_contents('php://input'), true) ?? [];
        try {
            $this->json($this->model->deploy((string) ($in['name'] ?? '')));
        } catch (\InvalidArgumentException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 500);
        }
    }
}
