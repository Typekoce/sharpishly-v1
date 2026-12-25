<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/** Boomi Platform API client. Credentials stay on the server. */
final class BoomiModel
{
    private const BASE = 'https://api.boomi.com/api/rest/v1';

    /** @return list<array{id: string, name: string}> First page of results only. */
    public function list(string $object): array
    {
        $data = $this->post("{$object}/query", ['QueryFilter' => new \stdClass()]);

        return array_map(
            fn(array $r): array => ['id' => (string) ($r['id'] ?? ''), 'name' => (string) ($r['name'] ?? '')],
            $data['result'] ?? []
        );
    }

    public function execute(string $processId, string $atomId): array
    {
        return $this->post('ExecutionRequest', [
            '@type' => 'ExecutionRequest',
            'processId' => $processId,
            'atomId' => $atomId,
        ]);
    }

    private function post(string $path, array $body): array
    {
        $account = (string) getenv('BOOMI_ACCOUNT_ID');
        $user = (string) getenv('BOOMI_USERNAME');
        $token = (string) getenv('BOOMI_API_TOKEN');
        if ($account === '' || $user === '' || $token === '') {
            throw new RuntimeException('Boomi credentials are not configured');
        }

        $ch = curl_init(self::BASE . '/' . rawurlencode($account) . '/' . $path);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($body),
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_USERPWD => "BOOMI_TOKEN.{$user}:{$token}",
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 30,
        ]);
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        $data = is_string($raw) ? json_decode($raw, true) : null;
        if ($status < 200 || $status >= 300 || !is_array($data)) {
            error_log("Boomi {$path} failed with HTTP {$status}: " . (string) $raw);
            throw new RuntimeException("Boomi request failed (HTTP {$status})");
        }

        return $data;
    }
}
