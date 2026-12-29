<?php
declare(strict_types=1);

namespace App\Controllers;

use RuntimeException;

/** JSON endpoints limited to the user IDs in BAKE_ADMIN_USER_IDS. */
abstract class AdminController extends BaseController
{
    protected function run(string $method, callable $action): void
    {
        $setting = defined('BAKE_ADMIN_USER_IDS') ? BAKE_ADMIN_USER_IDS : getenv('BAKE_ADMIN_USER_IDS');
        $admins = array_filter(array_map('intval', explode(',', (string) $setting)));
        $userId = (int) ($_SESSION['auth_user_id'] ?? 0);
        if (!in_array($userId, $admins, true)) {
            $this->json(['ok' => false, 'error' => 'Sign in with an admin account.'], 403);
            return;
        }
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method
            || ($method === 'POST' && !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json'))) {
            $this->json(['ok' => false, 'error' => 'Method not allowed'], 405);
            return;
        }
        $input = json_decode((string) file_get_contents('php://input'), true);

        try {
            $data = $action(is_array($input) ? $input : [], $userId);
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 422);
            return;
        }
        $this->json(['ok' => true, 'data' => $data]);
    }
}
