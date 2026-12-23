<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Exceptions\GcpException;
use App\Models\GcpModel;
use InvalidArgumentException;

/**
 * Dedicated MVC controller for simulating GCP endpoints.
 */
class GcpController extends BaseController
{
    public const ROUTES = [
        'index',
        'services',
        'request',
        'compute',
        'storage',
        'functions',
        'pubsub',
        'iam',
        'run',
    ];

    private GcpModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new GcpModel();
    }

    public function index(): void { $this->services(); }

    public function services(): void
    {
        $this->json([
            'success'  => true,
            'provider' => 'gcp-local-simulator',
            'region'   => $_GET['region'] ?? 'europe-west2',
            'services' => GcpModel::SERVICE_ACTIONS,
        ]);
        return;
    }

    public function request(): void
    {
        $input = $this->readInput();
        $rawService = $input['service'] ?? $input['Service'] ?? '';
        $service = is_scalar($rawService) ? strtolower(trim((string) $rawService)) : '';

        if (!$this->model->hasService($service)) {
            $this->json([
                'success' => false,
                'code'    => 'INVALID_SERVICE',
                'error'   => 'Unknown or missing GCP service.',
                'allowed' => array_keys(GcpModel::SERVICE_ACTIONS),
            ], 400);
            return;
        }

        $this->dispatchService($service, $this->pickAction($input), $this->extractParams($input));
    }

    public function compute(): void   { $this->handleService('compute'); }
    public function storage(): void   { $this->handleService('storage'); }
    public function functions(): void { $this->handleService('functions'); }
    public function pubsub(): void    { $this->handleService('pubsub'); }
    public function iam(): void       { $this->handleService('iam'); }
    public function run(): void       { $this->handleService('run'); }

    private function handleService(string $service): void
    {
        $input = $this->readInput();
        $this->dispatchService($service, $this->pickAction($input), $this->extractParams($input));
    }

    private function dispatchService(string $service, string $action, array $params): void
    {
        $supported = $this->model->supportedActions($service);

        if ($action === '') {
            $this->json([
                'success'          => true,
                'service'          => $service,
                'supportedActions' => $supported,
            ]);
            return;
        }

        if (!in_array($action, $supported, true)) {
            $this->json([
                'success'          => false,
                'code'             => 'INVALID_ACTION',
                'error'            => "Unsupported action '{$action}' for service '{$service}'.",
                'supportedActions' => $supported,
            ], 400);
            return;
        }

        try {
            $data = $this->model->dispatch($service, $action, $params);
            $this->json([
                'success'   => true,
                'provider'  => 'gcp',
                'service'   => $service,
                'action'    => $action,
                'requestId' => 'gcp-' . bin2hex(random_bytes(6)),
                'data'      => $data,
            ]);
            return;
        } catch (GcpException $e) {
            $this->json(['success' => false, 'code' => $e->errorCode, 'error' => $e->getMessage()], $e->httpStatus);
            return;
        } catch (InvalidArgumentException $e) {
            $this->json(['success' => false, 'code' => 'INVALID_PARAMETER', 'error' => $e->getMessage()], 400);
            return;
        } catch (\Throwable $e) {
            $msg = sprintf(
                'GcpController [%s::%s]: %s @ %s:%d',
                $service,
                $action,
                $e->getMessage(),
                $e->getFile(),
                $e->getLine()
            );
            if (isset($this->logger)) {
                $this->logger->error($msg);
            } else {
                error_log($msg);
            }
            $this->json(['success' => false, 'code' => 'INTERNAL_ERROR', 'error' => 'Internal server error.'], 500);
            return;
        }
    }

    private function pickAction(array $input): string
    {
        foreach (['action', 'Action'] as $key) {
            if (isset($input[$key]) && is_scalar($input[$key])) {
                $val = trim((string) $input[$key]);
                if ($val !== '') {
                    return $val;
                }
            }
        }
        return '';
    }

    private function extractParams(array $input): array
    {
        if (is_array($input['params'] ?? null)) {
            return $input['params'];
        }
        unset($input['service'], $input['Service'], $input['action'], $input['Action']);
        return $input;
    }

    private function readInput(): array
    {
        $post = $this->getPost();
        return array_merge($_GET, is_array($post) ? $post : []);
    }
}
