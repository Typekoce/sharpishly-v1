<?php

declare(strict_types=1);

namespace App\Models;

use App\Services\Orm;

class HcmModel extends BaseModel
{
    private Orm $orm;
    private string $host;
    private string $token;
    private string $version;
    private string $authType;

    public function __construct(?Orm $orm = null)
    {
        parent::__construct();
        $this->orm      = $orm ?? new Orm();
        $this->host     = $this->readSetting('ORACLE_HCM_HOST');
        $this->token    = $this->readSetting('ORACLE_HCM_TOKEN');
        $this->version  = $this->readSetting('ORACLE_HCM_VERSION') ?: 'latest';
        $this->authType = strtolower($this->readSetting('ORACLE_HCM_AUTH_TYPE') ?: 'bearer');
    }

    private function readSetting(string $key): string
    {
        $env = getenv($key);
        if ($env !== false) {
            return trim($env);
        }

        return defined($key) ? trim((string) constant($key)) : '';
    }

    public function validateConfig(): ?string
    {
        if ($this->host === '') {
            return 'ORACLE_HCM_HOST is not set';
        }
        if (!preg_match('/^[a-z0-9][a-z0-9.-]*\.oraclecloud\.com$/i', $this->host)) {
            return 'ORACLE_HCM_HOST is not a valid Oracle Cloud hostname';
        }
        if ($this->token === '') {
            return 'ORACLE_HCM_TOKEN is not set';
        }
        if (!in_array($this->authType, ['bearer', 'basic'], true)) {
            return 'ORACLE_HCM_AUTH_TYPE must be bearer or basic';
        }
        return null;
    }

    public function fetchRecords(array $filters = []): array
    {
        if ($err = $this->validateConfig()) {
            return ['ok' => false, 'status' => 500, 'message' => $err];
        }

        $result = $this->orm->execute([
            'source'    => 'OracleHcm',
            'action'    => 'read',
            'host'      => $this->host,
            'version'   => $this->version,
            'endpoint'  => 'workers',
            'token'     => $this->token,
            'auth_type' => $this->authType,
            'params'    => $filters,
        ]);

        if (!is_array($result) || isset($result['error'])) {
            $detail = is_array($result) ? ($result['error'] ?? 'unknown error') : 'invalid response';
            return [
                'ok'      => false,
                'status'  => 502,
                'message' => 'Oracle HCM request failed: ' . $detail,
            ];
        }

        return ['ok' => true, 'status' => 200, 'data' => $result];
    }
}