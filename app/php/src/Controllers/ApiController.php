<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Exceptions\ToolNotFoundException;
use App\Exceptions\ToolValidationException;
use App\Models\ApiModel;
use App\Models\ToolBuilderModel;
use Throwable;

class ApiController extends BaseController
{
    public function index(string $id = ''): void
    {
        $this->runAction(static fn(): array => [
            'id'     => $id,
            'result' => (new ApiModel())->find([
                'service'  => 'github',
                'endpoint' => 'repos/sharpishly/sharpishly',
                'method'   => 'GET',
            ]),
        ]);
    }

    protected function handleIndex(ToolBuilderModel $model): void
    {
        $this->requireMethod('GET');
        $this->runAction(fn(): array => ['ok' => true] + $model->catalog());
    }

    protected function handleShow(ToolBuilderModel $model): void
    {
        $this->requireMethod('GET');
        $name = (string) ($_GET['name'] ?? '');
        $this->runAction(fn(): array => ['ok' => true, 'tool' => $model->fetch($name)]);
    }

    protected function handleBuild(ToolBuilderModel $model): void
    {
        $this->requireMethod('POST');
        $this->runAction(fn(): array => $model->build($this->payload()), 201);
    }

    protected function handleValidate(ToolBuilderModel $model): void
    {
        $this->requireMethod('POST');
        $name = (string) ($this->payload()['name'] ?? '');
        $this->runAction(fn(): array => $model->lint($name));
    }

    protected function handleDelete(ToolBuilderModel $model): void
    {
        $this->requireMethod('POST');
        $name = (string) ($this->payload()['name'] ?? '');
        $this->runAction(fn(): array => $model->remove($name));
    }

    protected function requireMethod(string $expected): void
    {
        $actual = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        if ($actual !== strtoupper($expected)) {
            $this->json(['ok' => false, 'error' => 'Method not allowed'], 405);
        }
    }

    /** @return array<string, mixed> */
    protected function payload(): array
    {
        $data = $this->getPost();
        if ($data !== []) {
            return $data;
        }

        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }

        $decoded = json_decode($raw, true);
        if (!is_array($decoded)) {
            $this->json(['ok' => false, 'error' => 'Invalid JSON payload'], 400);
        }

        return $decoded;
    }

    protected function runAction(callable $fn, int $okCode = 200): void
    {
        try {
            $this->json($fn(), $okCode);
        } catch (ToolNotFoundException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage() ?: 'Not found'], 404);
        } catch (ToolValidationException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage() ?: 'Invalid request'], 422);
        } catch (Throwable $e) {
            error_log((string) $e);
            $this->json(['ok' => false, 'error' => 'Internal server error'], 500);
        }
    }
}