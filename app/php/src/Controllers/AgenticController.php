<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\AgenticModel;
use RuntimeException;

/** Routes: /php/agentic/<action> */
final class AgenticController extends BaseController
{
    public function list(): void
    {
        $this->run('GET', fn(AgenticModel $m) => ['agents' => $m->listAgents()]);
    }

    public function create(): void
    {
        $this->run('POST', function (AgenticModel $m, array $in) {
            $name = trim((string) ($in['name'] ?? ''));
            if ($name === '') {
                throw new RuntimeException('Agent name is required.');
            }
            return ['agent' => $m->createAgent($name, trim((string) ($in['role'] ?? '')), trim((string) ($in['model'] ?? '')))];
        });
    }

    public function start(): void  { $this->status('running', 'started'); }
    public function stop(): void   { $this->status('stopped', 'stopped'); }

    public function delete(): void
    {
        $this->run('POST', function (AgenticModel $m, array $in) {
            $m->deleteAgent((string) ($in['id'] ?? ''));
            return ['message' => 'Agent deleted.'];
        });
    }

    public function run_task(): void
    {
        $this->run('POST', fn(AgenticModel $m, array $in) =>
            ['output' => $m->runTask((string) ($in['id'] ?? ''), trim((string) ($in['prompt'] ?? '')))]);
    }

    public function logs(): void
    {
        $this->run('POST', fn(AgenticModel $m, array $in) => ['logs' => $m->getLogs((string) ($in['id'] ?? ''))]);
    }

    private function status(string $status, string $verb): void
    {
        $this->run('POST', function (AgenticModel $m, array $in) use ($status, $verb) {
            $m->updateStatus((string) ($in['id'] ?? ''), $status);
            return ['message' => "Agent {$verb}."];
        });
    }

    private function run(string $method, callable $action): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method
            || ($method === 'POST' && !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json'))) {
            $this->json(['success' => false, 'error' => 'Method not allowed'], 405);
        }
        $input = json_decode((string) file_get_contents('php://input'), true);
        try {
            $result = $action(new AgenticModel(), is_array($input) ? $input : []);
        } catch (RuntimeException $e) {
            $this->json(['success' => false, 'error' => $e->getMessage()], 400);
            return;
        }
        $this->json(['success' => true] + $result);
    }
}
