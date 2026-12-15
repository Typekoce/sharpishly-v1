<?php

declare(strict_types=1);

namespace App\Services;

class Orm extends BaseService
{
    private array $endpoints = [
        'AWS'             => 'https://ec2.us-east-1.amazonaws.com',
        'AwsHelloWorld'   => 'https://w4ygtkgcmijy7noprpz4mvxofq0qecmu.lambda-url.eu-north-1.on.aws/',
        'Xero'            => 'https://api.xero.com/api.xro/2.0',
        'Azure'           => 'https://management.azure.com',
        'AzureHelloWorld' => 'https://app-sharpishly-azure.azurewebsites.net/api/health',
        'AzureFoundry'    => 'https://{resource}.openai.azure.com/openai/v1',
        'ChatGPT'         => 'https://api.openai.com/v1/chat/completions',
        'Claude'          => 'https://api.anthropic.com/v1/messages',
        'Gemini'          => 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
        'Grok'            => 'https://api.x.ai/v1/chat/completions',
        'Kimi'            => 'https://api.moonshot.cn/v1/chat/completions',
        'DeepSeek'        => 'https://api.deepseek.com/v1/chat/completions',
        'Ollama'          => 'http://localhost:11434/api/generate',
        'Mistral'         => 'https://api.mistral.ai/v1/chat/completions',
        'Cohere'          => 'https://api.cohere.com/v2/chat',

        'Square'          => 'https://connect.squareup.com/v2/reports/sales',
        'OpenTable'       => 'https://api.opentable.com/v2/bookings',
        'Eventbrite'      => 'https://www.eventbriteapi.com/v3/organizations/me/events/',
        'ClickUp'         => 'https://api.clickup.com/api/v2/team',
        'GoogleCal'       => 'https://www.googleapis.com/calendar/v3/calendars/primary/events',
        'EventBriteHello' => 'https://www.eventbriteapi.com/v3/users/me/',

        'OracleHcm'       => 'https://{host}/hcmRestApi/resources/{version}',

        // job boards
        'GreenhouseBoard' => 'https://boards-api.greenhouse.io/v1/boards/{board}/jobs',
        'AshbyBoard'      => 'https://api.ashbyhq.com/v1/job-board/{board}',
    ];

    private array $actions = [
        'create' => 'POST',
        'read'   => 'GET',
        'update' => 'PUT',
        'delete' => 'DELETE',
    ];

    public function execute(array $conditions): array
    {
        $source = $conditions['source'] ?? null;
        if (!$source || !isset($this->endpoints[$source])) {
            return ['error' => 'invalid_source', 'message' => "Source {$source} not supported"];
        }

        if ($source === 'OracleHcm') {
            $host = trim((string) ($conditions['host'] ?? ''));
            if (!preg_match('/^[a-z0-9][a-z0-9.-]*\.oraclecloud\.com$/i', $host)) {
                return ['error' => 'invalid_host', 'message' => 'Invalid or missing Oracle Cloud host'];
            }
            $conditions['host'] = $host;
            $conditions['version'] = trim((string) ($conditions['version'] ?? 'latest')) ?: 'latest';
        }

        $action = strtolower($conditions['action'] ?? 'read');
        $method = $conditions['method'] ?? $this->actions[$action] ?? 'GET';
        $url    = $this->endpoints[$source];

        foreach (['host', 'version', 'resource', 'model', 'board'] as $placeholder) {
            if (isset($conditions[$placeholder])) {
                $url = str_replace('{' . $placeholder . '}', (string) $conditions[$placeholder], $url);
            }
        }

        if (!empty($conditions['endpoint'])) {
            $url = rtrim($url, '/') . '/' . ltrim((string) $conditions['endpoint'], '/');
        }
        if (!empty($conditions['id'])) {
            $url = rtrim($url, '/') . '/' . $conditions['id'];
        }

        $params = $conditions['params'] ?? [];
        if (($apiKey = $conditions['api_key'] ?? null) && $source === 'Gemini') {
            $params['key'] = $apiKey;
        }
        if (!empty($params)) {
            $url .= '?' . http_build_query($params);
        }

        $headers = $conditions['headers'] ?? ['Content-Type: application/json'];
        $token   = $this->resolveToken($source, $conditions);

        if ($token) {
            $authType = strtolower((string) ($conditions['auth_type'] ?? 'bearer'));
            if ($source === 'Claude') {
                $headers[] = "x-api-key: {$token}";
                $headers[] = 'anthropic-version: 2023-06-01';
            } elseif ($source === 'OracleHcm' && $authType === 'basic') {
                $headers[] = 'Authorization: Basic ' . base64_encode($token);
            } elseif ($source !== 'Gemini') {
                $headers[] = "Authorization: Bearer {$token}";
            }
        }

        $response = $this->curlRequest($url, $method, $headers, $conditions['data'] ?? [], true);
        if ($response === null) {
            return ['error' => 'request_failed'];
        }

        $status = (int) ($response['status'] ?? 0);
        if ($status >= 400) {
            return ['error' => "http_{$status}"];
        }

        return is_array($response['body'] ?? null) ? $response['body'] : ['error' => 'invalid_response'];
    }

    private function resolveToken(string $source, array $conditions): ?string
    {
        if (!empty($conditions['token'])) {
            return (string) $conditions['token'];
        }
        if (!empty($conditions['api_key'])) {
            return (string) $conditions['api_key'];
        }

        $envConfig = function_exists('get_env') ? get_env() : [];

        return match ($source) {
            'OracleHcm' => defined('ORACLE_HCM_TOKEN')
                ? ORACLE_HCM_TOKEN
                : ($envConfig['oracle_hcm_token'] ?? null),
            'Eventbrite', 'EventBriteHello' => defined('EVENTBRITE_TOKEN')
                ? EVENTBRITE_TOKEN
                : ($envConfig['eventbrite_token'] ?? null),
            default => null,
        };
    }

    public function executeParallel(array $sources): array
    {
        $results = [];

        foreach ($sources as $alias => $source) {
            $key = is_string($alias) ? $alias : $source;
            $url = $this->endpoints[$source] ?? $source;

            $results[$key] = $this->curlRequest($url, 'GET');
        }

        return $results;
    }
}