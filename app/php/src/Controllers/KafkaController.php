<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\KafkaModel;
use RuntimeException;

final class KafkaController extends BaseController
{
    public function topics(): void   { $this->run(fn(KafkaModel $m) => $m->topics()); }
    public function topic(): void    { $this->run(fn(KafkaModel $m) => $m->topic((string) ($_GET['name'] ?? ''))); }
    public function groups(): void   { $this->run(fn(KafkaModel $m) => $m->groups()); }
    public function group(): void    { $this->run(fn(KafkaModel $m) => $m->group((string) ($_GET['name'] ?? ''))); }
    public function messages(): void { $this->run(fn(KafkaModel $m) => $m->messages((string) ($_GET['name'] ?? ''))); }

    public function action(): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
        }
        $body = json_decode((string) file_get_contents('php://input'), true);
        $this->run(fn(KafkaModel $m) => $m->act(
            (string) ($body['action'] ?? ''),
            (string) ($body['name'] ?? ''),
            is_array($body['options'] ?? null) ? $body['options'] : []
        ));
    }

    private function run(callable $fn): void
    {
        // Only the accounts listed in KAFKA_ADMIN_USER_IDS may use Kafka.
        $admins = array_filter(array_map('intval', explode(',', KafkaModel::setting('KAFKA_ADMIN_USER_IDS'))));
        if (!in_array((int) ($_SESSION['auth_user_id'] ?? 0), $admins, true)) {
            $this->json(['ok' => false, 'error' => 'Sign in with a Kafka admin account.'], 403);
        }
        session_write_close();

        try {
            $data = $fn(new KafkaModel());
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 400);
            return;
        }
        $this->json(['ok' => true, 'data' => $data]);
    }
}
