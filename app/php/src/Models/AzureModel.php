<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/**
 * Azure Resource Manager (ARM) API client.
 * Credentials and Entra ID tokens stay on the server.
 */
final class AzureModel
{
    private const ARM_BASE   = 'https://management.azure.com';
    private const ARM_SCOPE  = 'https://management.azure.com/.default';
    private const API_RES    = '2021-04-01';
    private const API_COMPUTE = '2024-07-01';
    private const API_SUBS   = '2022-12-01';

    /** @return list<array{id: string, name: string, state: string}> */
    public function subscriptions(): array
    {
        $data = $this->request('GET', '/subscriptions?api-version=' . self::API_SUBS);
        $rows = is_array($data['value'] ?? null) ? $data['value'] : [];

        return array_map(
            static fn(array $r): array => [
                'id'    => (string) ($r['subscriptionId'] ?? ''),
                'name'  => (string) ($r['displayName'] ?? $r['subscriptionId'] ?? ''),
                'state' => (string) ($r['state'] ?? ''),
            ],
            $rows
        );
    }

    /** @return list<array{id: string, name: string, type: string, location: string}> */
    public function resources(string $subscriptionId, string $resourceGroup = ''): array
    {
        $sub = rawurlencode($subscriptionId);
        $path = $resourceGroup !== ''
            ? "/subscriptions/{$sub}/resourceGroups/" . rawurlencode($resourceGroup) . '/resources?api-version=' . self::API_RES
            : "/subscriptions/{$sub}/resources?api-version=" . self::API_RES;

        $data = $this->request('GET', $path);
        $rows = is_array($data['value'] ?? null) ? $data['value'] : [];

        return array_map(
            static fn(array $r): array => [
                'id'       => (string) ($r['id'] ?? ''),
                'name'     => (string) ($r['name'] ?? ''),
                'type'     => (string) ($r['type'] ?? ''),
                'location' => (string) ($r['location'] ?? ''),
            ],
            $rows
        );
    }

    /** @return list<array{id: string, name: string, resourceGroup: string, location: string}> */
    public function virtualMachines(string $subscriptionId, string $resourceGroup = ''): array
    {
        $sub = rawurlencode($subscriptionId);
        $path = $resourceGroup !== ''
            ? "/subscriptions/{$sub}/resourceGroups/" . rawurlencode($resourceGroup)
                . '/providers/Microsoft.Compute/virtualMachines?api-version=' . self::API_COMPUTE
            : "/subscriptions/{$sub}/providers/Microsoft.Compute/virtualMachines?api-version=" . self::API_COMPUTE;

        $data = $this->request('GET', $path);
        $rows = is_array($data['value'] ?? null) ? $data['value'] : [];

        return array_map(function (array $r): array {
            $id = (string) ($r['id'] ?? '');
            return [
                'id'            => $id,
                'name'          => (string) ($r['name'] ?? ''),
                'resourceGroup' => $this->extractResourceGroup($id),
                'location'      => (string) ($r['location'] ?? ''),
            ];
        }, $rows);
    }

    /** @return array<string, mixed> */
    public function executeVmAction(
        string $subscriptionId,
        string $resourceGroup,
        string $vmName,
        string $action
    ): array {
        $path = sprintf(
            '/subscriptions/%s/resourceGroups/%s/providers/Microsoft.Compute/virtualMachines/%s/%s?api-version=%s',
            rawurlencode($subscriptionId),
            rawurlencode($resourceGroup),
            rawurlencode($vmName),
            rawurlencode($action),
            self::API_COMPUTE
        );

        return $this->request('POST', $path, []);
    }

    private function extractResourceGroup(string $armId): string
    {
        if (preg_match('#/resourceGroups/([^/]+)#i', $armId, $matches) === 1) {
            return $matches[1];
        }
        return '';
    }

    private function accessToken(): string
    {
        $tenantId     = trim((string) getenv('AZURE_TENANT_ID'));
        $clientId     = trim((string) getenv('AZURE_CLIENT_ID'));
        $clientSecret = trim((string) getenv('AZURE_CLIENT_SECRET'));

        if ($tenantId === '' || $clientId === '' || $clientSecret === '') {
            throw new RuntimeException('Azure service principal credentials are not configured');
        }

        $cacheFile = sys_get_temp_dir() . '/azure_token_' . hash('sha256', $tenantId . '|' . $clientId) . '.json';
        if (is_file($cacheFile)) {
            $cached = json_decode((string) file_get_contents($cacheFile), true);
            if (is_array($cached)
                && !empty($cached['access_token'])
                && ((int) ($cached['expires_at'] ?? 0)) > (time() + 60)) {
                return (string) $cached['access_token'];
            }
        }

        $tokenUrl = 'https://login.microsoftonline.com/' . rawurlencode($tenantId) . '/oauth2/v2.0/token';
        $form = http_build_query([
            'client_id'     => $clientId,
            'client_secret' => $clientSecret,
            'scope'         => self::ARM_SCOPE,
            'grant_type'    => 'client_credentials',
        ], '', '&', PHP_QUERY_RFC3986);

        $ch = curl_init($tokenUrl);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $form,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/x-www-form-urlencoded'],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 20,
        ]);
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        $data = is_string($raw) ? json_decode($raw, true) : null;
        if ($status < 200 || $status >= 300 || !is_array($data) || empty($data['access_token'])) {
            error_log("Azure token request failed with HTTP {$status}: " . (string) $raw);
            throw new RuntimeException("Azure authentication failed (HTTP {$status})");
        }

        $expiresIn = max(60, (int) ($data['expires_in'] ?? 3600));
        @file_put_contents($cacheFile, json_encode([
            'access_token' => $data['access_token'],
            'expires_at'   => time() + $expiresIn,
        ]), LOCK_EX);

        return (string) $data['access_token'];
    }

    /** @return array<string, mixed> */
    private function request(string $method, string $path, ?array $body = null): array
    {
        $token = $this->accessToken();
        $url = self::ARM_BASE . $path;

        $headers = [
            'Authorization: Bearer ' . $token,
            'Accept: application/json',
        ];

        $opts = [
            CURLOPT_CUSTOMREQUEST  => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER         => true,
            CURLOPT_TIMEOUT        => 30,
        ];

        if ($body !== null) {
            $encoded = json_encode($body);
            $headers[] = 'Content-Type: application/json';
            $opts[CURLOPT_POSTFIELDS] = $encoded;
        }

        $opts[CURLOPT_HTTPHEADER] = $headers;

        $ch = curl_init($url);
        curl_setopt_array($ch, $opts);
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $headerSize = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        curl_close($ch);

        if (!is_string($raw)) {
            throw new RuntimeException('Azure request failed (transport error)');
        }

        $headerBlock = substr($raw, 0, $headerSize);
        $payload = substr($raw, $headerSize);
        $decoded = $payload !== '' ? json_decode($payload, true) : [];

        if ($status < 200 || $status >= 300) {
            error_log("Azure {$method} {$path} failed with HTTP {$status}: {$payload}");
            throw new RuntimeException("Azure request failed (HTTP {$status})");
        }

        $result = is_array($decoded) ? $decoded : ['raw' => $payload];

        // Preserve async LRO polling location for 202 Accepted actions (start/restart/deallocate).
        if (preg_match('/^Location:\s*(.+)$/mi', $headerBlock, $m) === 1) {
            $result['operationLocation'] = trim($m[1]);
        }
        $result['httpStatus'] = $status;

        return $result;
    }
}
