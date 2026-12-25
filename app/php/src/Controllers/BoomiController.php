<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\BoomiModel;
use RuntimeException;

final class BoomiController extends BaseController
{
    public function processes(): void { $this->run(fn(BoomiModel $m) => $m->list('Process')); }
    public function atoms(): void     { $this->run(fn(BoomiModel $m) => $m->list('Atom')); }

    public function execute(): void
    {
        // Requiring JSON blocks plain cross-site form posts.
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
        }

        $body = json_decode((string) file_get_contents('php://input'), true);
        $process = (string) ($body['processId'] ?? '');
        $atom = (string) ($body['atomId'] ?? '');
        if ($process === '' || $atom === '') {
            $this->json(['ok' => false, 'error' => 'processId and atomId are required'], 422);
        }

        $this->run(fn(BoomiModel $m) => $m->execute($process, $atom));
    }

    private function run(callable $action): void
    {
        try {
            $data = $action(new BoomiModel());
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 502);
            return;
        }
        $this->json(['ok' => true, 'data' => $data]);
    }
}
