<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\KotlinModel;
use RuntimeException;

final class KotlinController extends BaseController
{
    public function index(): void
    {
        $this->json([
            'ok' => true,
            'module' => 'kotlin',
            'actions' => ['generate', 'status'],
        ]);
    }

    public function generate(): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
            return;
        }

        $body = json_decode((string) file_get_contents('php://input'), true);
        $module = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($body['module'] ?? 'boomi'));
        $package = (string) ($body['package'] ?? 'com.sharpishly.boomi');
        $targetDir = (string) ($body['targetDir'] ?? sys_get_temp_dir() . '/kotlin_' . strtolower($module ?: 'boomi'));

        if ($module === '' || $package === '') {
            $this->json(['ok' => false, 'error' => 'module and package are required'], 422);
            return;
        }

        try {
            $model = new KotlinModel();
            $result = $model->generateModule($module, $package, $targetDir);
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 500);
            return;
        }

        $this->json(['ok' => true, 'data' => $result]);
    }
}
