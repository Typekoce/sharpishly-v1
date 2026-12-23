<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Exceptions\AwsException;
use App\Models\AwsModel;
use InvalidArgumentException;

/**
 * Thin MVC controller for the local AWS API simulator.
 * Delegates state, locking, blob storage, and service simulation to AwsModel.
 */
class AwsController extends BaseController
{
    public const ROUTES = [
        'index',
        'services',
        'request',
        'ec2',
        'sms',
        'buckets',
        'lambda',
        'sqs',
        'iam',
    ];

    private AwsModel $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new AwsModel();
    }

    public function index(): void
    {
        $this->services();
    }

    public function services(): void
    {
        $this->json([
            'success'  => true,
            'provider' => 'aws-local-simulator',
            'region'   => $_GET['region'] ?? 'eu-west-2',
            'services' => AwsModel::SERVICE_ACTIONS,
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
                'code'    => 'InvalidService',
                'error'   => 'Unknown or missing service.',
                'allowed' => array_keys(AwsModel::SERVICE_ACTIONS),
            ], 400);
            return;
        }

        $this->dispatchService($service, $this->pickAction($input), $this->extractParams($input));
    }

    public function ec2(): void     { $this->handleServiceMethod('ec2'); }
    public function sms(): void     { $this->handleServiceMethod('sms'); }
    public function buckets(): void { $this->handleServiceMethod('buckets'); }
    public function lambda(): void  { $this->handleServiceMethod('lambda'); }
    public function sqs(): void     { $this->handleServiceMethod('sqs'); }
    public function iam(): void     { $this->handleServiceMethod('iam'); }

    private function handleServiceMethod(string $service): void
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
                'code'             => 'InvalidAction',
                'error'            => "Unsupported action '{$action}' for service '{$service}'.",
                'supportedActions' => $supported,
            ], 400);
            return;
        }

        try {
            $payload = $this->model->dispatch($service, $action, $params);
            $this->json([
                'success'   => true,
                'service'   => $service,
                'action'    => $action,
                'requestId' => 'sim-' . bin2hex(random_bytes(6)),
                'data'      => $payload,
            ]);
            return;
        } catch (AwsException $e) {
            $this->json([
                'success' => false,
                'code'    => $e->awsCode,
                'error'   => $e->getMessage(),
            ], $e->httpStatus);
            return;
        } catch (InvalidArgumentException $e) {
            $this->json([
                'success' => false,
                'code'    => 'InvalidParameterValue',
                'error'   => $e->getMessage(),
            ], 400);
            return;
        } catch (\Throwable $e) {
            $msg = sprintf(
                'AwsController [%s::%s]: %s @ %s:%d',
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
            $this->json([
                'success' => false,
                'code'    => 'InternalError',
                'error'   => 'Internal server error.',
            ], 500);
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
        foreach (['Action', 'action'] as $key) {
            if (isset($_GET[$key]) && is_scalar($_GET[$key])) {
                $val = trim((string) $_GET[$key]);
                if ($val !== '') {
                    return $val;
                }
            }
        }
        return '';
    }

    private function extractParams(array $input): array
    {
        return is_array($input['params'] ?? null) ? $input['params'] : $input;
    }

    private function readInput(): array
    {
        $post = $this->getPost();
        return array_merge($_GET, is_array($post) ? $post : []);
    }
}
