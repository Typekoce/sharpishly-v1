<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\AzureModel;
use RuntimeException;

final class AzureController extends BaseController
{
    public function subscriptions(): void
    {
        $this->run(fn(AzureModel $m): array => $m->subscriptions());
    }

    public function resources(): void
    {
        $subscriptionId = $this->queryParam('subscriptionId');
        $resourceGroup = $this->queryParam('resourceGroup');
        if ($subscriptionId === '') {
            $this->json(['ok' => false, 'error' => 'subscriptionId is required'], 422);
            return;
        }

        $this->run(fn(AzureModel $m): array => $m->resources($subscriptionId, $resourceGroup));
    }

    public function vms(): void
    {
        $subscriptionId = $this->queryParam('subscriptionId');
        $resourceGroup = $this->queryParam('resourceGroup');
        if ($subscriptionId === '') {
            $this->json(['ok' => false, 'error' => 'subscriptionId is required'], 422);
            return;
        }

        $this->run(fn(AzureModel $m): array => $m->virtualMachines($subscriptionId, $resourceGroup));
    }

    public function execute(): void
    {
        // Requiring JSON blocks plain cross-site form posts.
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
            return;
        }

        $body = json_decode((string) file_get_contents('php://input'), true);
        if (!is_array($body)) {
            $this->json(['ok' => false, 'error' => 'Invalid JSON payload'], 400);
            return;
        }

        $subscriptionId = trim((string) ($body['subscriptionId'] ?? ''));
        $resourceGroup  = trim((string) ($body['resourceGroup'] ?? ''));
        $vmName         = trim((string) ($body['vmName'] ?? ''));
        $action         = trim((string) ($body['action'] ?? 'start'));

        if ($subscriptionId === '' || $resourceGroup === '' || $vmName === '') {
            $this->json([
                'ok' => false,
                'error' => 'subscriptionId, resourceGroup, and vmName are required',
            ], 422);
            return;
        }

        if (!in_array($action, ['start', 'restart', 'deallocate', 'powerOff'], true)) {
            $this->json(['ok' => false, 'error' => 'Unsupported VM action'], 422);
            return;
        }

        $this->run(fn(AzureModel $m): array => $m->executeVmAction(
            $subscriptionId,
            $resourceGroup,
            $vmName,
            $action
        ));
    }

    private function queryParam(string $key): string
    {
        return trim((string) ($_GET[$key] ?? ''));
    }

    private function run(callable $action): void
    {
        try {
            $data = $action(new AzureModel());
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 502);
            return;
        }
        $this->json(['ok' => true, 'data' => $data]);
    }
}
