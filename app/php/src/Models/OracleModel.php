<?php
declare(strict_types=1);

namespace App\Models;

use App\Services\BaseService;

/**
 * OracleModel
 *
 * Zero-dependency Model abstraction backing OracleController for Co-op
 * Job ID 1074381 (Application Engineer – Oracle HCM and AI).
 *
 * Architecture (CONTEXT.md):
 * - Extends BaseModel and uses $this->db->find(), $this->db->save(), and
 *   $this->db->createTable() (no raw SQL in controllers).
 * - Persists records across existing project tables (jobs, logs,
 *   integration_workflows, notifications, projects) with graceful
 *   schema creation helpers where needed.
 * - Delegates external AI/automation calls cleanly through a lightweight
 *   BaseService transport helper without tight coupling between PHP and Python.
 */
class OracleModel extends BaseModel
{
    private const TABLE_JOBS       = 'jobs';
    private const TABLE_LOGS       = 'logs';
    private const TABLE_WORKFLOWS  = 'integration_workflows';
    private const TABLE_PROJECTS   = 'projects';

    private const RECORD_PREFIX_REQ  = 'oracle_req:';
    private const RECORD_PREFIX_CFG  = 'oracle_cfg:';
    private const RECORD_PREFIX_DIAG = 'oracle_diag:';
    private const RECORD_PREFIX_REL  = 'oracle_rel:';

    private ?OracleTransportService $transport = null;

    public function __construct()
    {
        parent::__construct();
        $this->transport = new OracleTransportService();
    }

    /**
     * GET /php/oracle/index
     * Aggregates platform health, active module counts, and recent audit/job state.
     */
    public function getPlatformOverview(): array
    {
        $workflows   = $this->safeFind(['tbl' => self::TABLE_WORKFLOWS, 'order' => ['id' => 'DESC'], 'limit' => 25]);
        $jobs        = $this->safeFind(['tbl' => self::TABLE_JOBS, 'order' => ['id' => 'DESC'], 'limit' => 50]);
        $logs        = $this->safeFind(['tbl' => self::TABLE_LOGS, 'order' => ['id' => 'DESC'], 'limit' => 20]);
        $releases    = $this->listReleaseAssessments();
        $requirements = $this->listRequirements();

        $auditErrors = 0;
        foreach ($logs as $row) {
            if (strtoupper((string) ($row['level'] ?? '')) === 'ERROR') {
                $auditErrors++;
            }
        }

        return [
            'modules' => ['Core HR', 'Absence', 'Compensation', 'Payroll', 'Journeys / AI'],
            'kpis'    => [
                'workflows'    => count($workflows),
                'requirements' => count($requirements),
                'releases'     => count($releases),
                'audit_errors' => $auditErrors,
            ],
            'recent_workflows' => array_slice($workflows, 0, 5),
            'recent_jobs'      => array_slice($jobs, 0, 5),
            'auth_reminder'    => 'Verify OAuth token caching ahead of Fusion REST/SOAP basic-auth deprecation.',
        ];
    }

    /**
     * GET /php/oracle/user/{id}
     * Looks up a worker/person record from staged integration workflows or jobs.
     */
    public function findWorker(string $workerId): ?array
    {
        $workflows = $this->safeFind([
            'tbl'   => self::TABLE_WORKFLOWS,
            'order' => ['id' => 'DESC'],
            'limit' => 100,
        ]);

        foreach ($workflows as $row) {
            $payload = $this->decodeJson((string) ($row['payload'] ?? ''));
            $candidateId = (string) ($payload['workerId'] ?? $payload['worker_id'] ?? $payload['personNumber'] ?? '');

            if ($candidateId !== '' && strcasecmp($candidateId, $workerId) === 0) {
                return [
                    'worker_id'       => $candidateId,
                    'source_system'   => $row['source_system'] ?? 'Oracle HCM',
                    'status'          => $row['status'] ?? 'active',
                    'effective_date'  => $payload['effectiveDate'] ?? null,
                    'department_id'   => $payload['departmentId'] ?? null,
                    'assignment_meta' => $payload,
                ];
            }
        }

        return null;
    }

    /**
     * GET /php/oracle/requirements
     */
    public function listRequirements(): array
    {
        return $this->readTaggedRecords(self::RECORD_PREFIX_REQ);
    }

    /**
     * POST /php/oracle/requirements
     */
    public function saveRequirement(array $input): array
    {
        $record = [
            'id'                   => uniqid('req_', false),
            'team'                 => $input['team'],
            'hcm_module'           => $input['hcm_module'],
            'title'                => $input['title'],
            'problem_statement'    => $input['problem_statement'],
            'proposed_solution'    => $input['proposed_solution'] !== ''
                ? $input['proposed_solution']
                : $this->suggestSolution($input['hcm_module'], $input['problem_statement']),
            'automation_candidate' => (bool) $input['automation_candidate'],
            'status'               => 'analysed',
            'created_at'           => date('Y-m-d H:i:s'),
        ];

        $this->saveTaggedRecord(self::RECORD_PREFIX_REQ, $record['id'], $record, 'pending');
        $this->recordAudit('INFO', 'Oracle requirement recorded', [
            'id'     => $record['id'],
            'module' => $record['hcm_module'],
            'team'   => $record['team'],
        ]);

        return $record;
    }

    /**
     * POST /php/oracle/configure
     */
    public function applyModuleConfig(string $module, string $key, mixed $value): array
    {
        $record = [
            'module'       => $module,
            'config_key'   => $key,
            'config_value' => $value,
            'status'       => 'applied',
            'updated_at'   => date('Y-m-d H:i:s'),
        ];

        $tagId = md5($module . ':' . $key);
        $this->saveTaggedRecord(self::RECORD_PREFIX_CFG, $tagId, $record, 'completed');
        $this->recordAudit('INFO', "HCM config updated: {$module}.{$key}", ['value' => $value]);

        return $record;
    }

    /**
     * POST /php/oracle/triage
     * Classifies colleague HCM requests with policy hints and queues an AI/job record.
     */
    public function triageColleagueRequest(string $workerId, string $prompt): array
    {
        $lower = strtolower($prompt);

        $category = 'General HCM Query';
        $policy   = 'POL-HCM-01';
        $escalation = 'Self-Service / Digital Assistant';

        if (str_contains($lower, 'leave') || str_contains($lower, 'absence') || str_contains($lower, 'carry over')) {
            $category = 'Absence & Leave';
            $policy   = 'POL-LEAVE-04';
        } elseif (str_contains($lower, 'pay') || str_contains($lower, 'salary') || str_contains($lower, 'dispute')) {
            $category   = 'Payroll & Compensation';
            $policy     = 'POL-COMP-02';
            $escalation = 'Human HR / Payroll Escalation';
        } elseif (str_contains($lower, 'transfer') || str_contains($lower, 'manager') || str_contains($lower, 'cost-center')) {
            $category = 'Assignment & Org Change';
            $policy   = 'POL-ORG-03';
        }

        $draft = [
            'request_id'     => 'HCM-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 6)),
            'worker_id'      => $workerId !== '' ? $workerId : 'UNSPECIFIED',
            'prompt_excerpt' => mb_substr($prompt, 0, 240),
        ];

        $aiHint = $this->transport?->probeAiHealth() ?? ['reachable' => false];

        $this->db->save(self::TABLE_JOBS, [
            'payload'      => json_encode(['triage' => $draft, 'category' => $category], JSON_THROW_ON_ERROR),
            'status'       => 'completed',
            'current_step' => 'triage_classified',
            'progress'     => 100,
            'pref'         => 'oracle_triage',
            'content'      => $prompt,
        ]);

        return [
            'category'      => $category,
            'cited_policy'  => $policy,
            'escalation'    => $escalation,
            'draft_payload' => $draft,
            'ai_service'    => $aiHint,
        ];
    }

    /**
     * POST /php/oracle/automate
     * Stages an automation workflow into integration_workflows for async execution.
     */
    public function triggerAutomation(string $workflow, array $context): array
    {
        $payloadJson = json_encode([
            'workflow' => $workflow,
            'context'  => $context,
            'queued_at' => date('c'),
        ], JSON_THROW_ON_ERROR);

        $savedId = $this->db->save(self::TABLE_WORKFLOWS, [
            'title'         => "Automation: {$workflow}",
            'source_system' => 'Oracle HCM',
            'target_system' => 'AI Automation Queue',
            'payload'       => $payloadJson,
            'status'        => 'queued',
        ]);

        $this->recordAudit('INFO', "Automation workflow queued: {$workflow}", ['workflow_id' => $savedId]);

        return [
            'workflow_id' => $savedId,
            'workflow'    => $workflow,
            'status'      => 'queued',
        ];
    }

    /**
     * GET /php/oracle/reports
     * Builds workforce & integration summary metrics from persisted tables.
     */
    public function buildWorkforceReport(string $domain): array
    {
        $workflows = $this->safeFind(['tbl' => self::TABLE_WORKFLOWS, 'order' => ['id' => 'DESC'], 'limit' => 200]);
        $jobs      = $this->safeFind(['tbl' => self::TABLE_JOBS, 'order' => ['id' => 'DESC'], 'limit' => 200]);

        $byStatus = [];
        foreach ($workflows as $wf) {
            $st = (string) ($wf['status'] ?? 'unknown');
            $byStatus[$st] = ($byStatus[$st] ?? 0) + 1;
        }

        return [
            'domain'             => $domain,
            'generated_at'       => date('c'),
            'workflow_count'     => count($workflows),
            'workflows_by_state' => $byStatus,
            'job_count'          => count($jobs),
        ];
    }

    /**
     * POST /php/oracle/sync
     * Validates JSON or CSV HCM integration payloads and records an audit entry.
     */
    public function validateAndStageSync(string $source, string $payload): array
    {
        $errors  = [];
        $trimmed = trim($payload);
        $parsed  = null;

        if (str_starts_with($trimmed, '{') || str_starts_with($trimmed, '[')) {
            $decoded = json_decode($trimmed, true);
            if (!is_array($decoded)) {
                $errors[] = 'Invalid JSON payload.';
            } else {
                $parsed = $decoded;
                if (isset($decoded['deltaAmount']) && (float) $decoded['deltaAmount'] < 0 && empty($decoded['currency'])) {
                    $errors[] = 'Negative compensation delta requires a 3-letter ISO-4217 currency.';
                }
            }
        } else {
            $lines = preg_split('/\r\n|\r|\n/', $trimmed) ?: [];
            if (count($lines) < 2 || !str_contains($lines[0], ',')) {
                $errors[] = 'CSV payload must include a comma-separated header and at least one row.';
            } else {
                $parsed = ['csv_rows' => count($lines) - 1];
            }
        }

        $isValid = empty($errors);
        $status  = $isValid ? 'staged' : 'error';

        $this->db->save(self::TABLE_WORKFLOWS, [
            'title'         => "Sync: {$source}",
            'source_system' => $source,
            'target_system' => 'Oracle HCM Cloud',
            'payload'       => json_encode($parsed ?? ['raw_length' => strlen($payload)], JSON_THROW_ON_ERROR),
            'status'        => $status,
        ]);

        $this->recordAudit(
            $isValid ? 'INFO' : 'ERROR',
            $isValid ? "Sync validated for {$source}" : implode(' | ', $errors),
            ['source' => $source]
        );

        $recentLogs = $this->safeFind(['tbl' => self::TABLE_LOGS, 'order' => ['id' => 'DESC'], 'limit' => 25]);

        return [
            'valid'     => $isValid,
            'errors'    => $errors,
            'message'   => $isValid ? 'Payload validated and staged.' : 'Validation failed.',
            'auditLogs' => $recentLogs,
        ];
    }

    /**
     * GET /php/oracle/diagnostics
     */
    public function listDiagnostics(): array
    {
        return $this->readTaggedRecords(self::RECORD_PREFIX_DIAG);
    }

    /**
     * POST /php/oracle/diagnostics
     */
    public function analyzeIncident(string $incidentCode, string $symptom, array $context): array
    {
        $code = $incidentCode !== '' ? $incidentCode : 'INC-' . strtoupper(substr(md5($symptom), 0, 6));
        $lower = strtolower($symptom);

        $rootCause = 'Pending supplier/Oracle trace correlation; inspect HDL/REST error logs and effective dates.';
        $action    = 'Reproduce in non-prod HCM pod, capture correlation ID, and verify payroll/assignment lock state.';

        if (str_contains($lower, 'currency') || str_contains($lower, 'comp')) {
            $rootCause = 'Compensation payload missing ISO-4217 currency or violating salary basis rules.';
            $action    = 'Enforce currency validation prior to HCM REST/HDL import.';
        } elseif (str_contains($lower, '401') || str_contains($lower, 'token') || str_contains($lower, 'auth')) {
            $rootCause = 'OAuth token expired or scope mismatch on Fusion REST endpoint.';
            $action    = 'Rotate client assertion credentials and verify token cache TTL skew.';
        }

        $analysis = [
            'incident_code' => $code,
            'symptom'       => $symptom,
            'root_cause'    => $rootCause,
            'recommended'   => $action,
            'recorded_at'   => date('Y-m-d H:i:s'),
        ];

        $this->saveTaggedRecord(self::RECORD_PREFIX_DIAG, $code, $analysis, 'investigating');
        $this->recordAudit('ERROR', "RCA logged for {$code}: {$symptom}", $context);

        return $analysis;
    }

    /**
     * GET /php/oracle/releases
     */
    public function listReleaseAssessments(): array
    {
        return $this->readTaggedRecords(self::RECORD_PREFIX_REL);
    }

    /**
     * POST /php/oracle/releases
     */
    public function recordReleaseAssessment(array $input): array
    {
        $id = 'rel_' . uniqid('', false);
        $record = [
            'id'               => $id,
            'release_cycle'    => $input['release_cycle'],
            'title'            => $input['title'],
            'hcm_module'       => $input['hcm_module'],
            'impact_level'     => $input['impact_level'],
            'regression_suite' => $input['regression_suite'],
            'adopt_ai_feature' => (bool) $input['adopt_ai_feature'],
            'status'           => 'conditional',
            'created_at'       => date('Y-m-d H:i:s'),
        ];

        $this->saveTaggedRecord(self::RECORD_PREFIX_REL, $id, $record, 'pending');
        $this->recordAudit('INFO', "Release assessment logged: {$record['release_cycle']} - {$record['title']}");

        return $record;
    }

    // -------------------------------------------------------------------------
    // Internal DRY Persistence Helpers (via BaseModel::$db)
    // -------------------------------------------------------------------------

    private function saveTaggedRecord(string $prefix, string $key, array $data, string $status): void
    {
        $this->db->save(self::TABLE_JOBS, [
            'payload'      => json_encode($data, JSON_THROW_ON_ERROR),
            'status'       => $status,
            'current_step' => $prefix . $key,
            'progress'     => $status === 'completed' ? 100 : 50,
            'pref'         => rtrim($prefix, ':'),
            'content'      => (string) ($data['title'] ?? $data['symptom'] ?? $key),
        ]);
    }

    private function readTaggedRecords(string $prefix): array
    {
        $rows = $this->safeFind([
            'tbl'   => self::TABLE_JOBS,
            'where' => ['pref' => rtrim($prefix, ':')],
            'order' => ['id' => 'DESC'],
            'limit' => 50,
        ]);

        $records = [];
        foreach ($rows as $row) {
            $decoded = $this->decodeJson((string) ($row['payload'] ?? ''));
            if ($decoded !== null) {
                $decoded['_job_id'] = $row['id'] ?? null;
                $records[] = $decoded;
            }
        }

        return $records;
    }

    private function recordAudit(string $level, string $message, array $context = []): void
    {
        try {
            $this->db->save(self::TABLE_LOGS, [
                'level'   => $level,
                'message' => $message,
                'context' => json_encode($context, JSON_THROW_ON_ERROR),
            ]);
        } catch (\Throwable $e) {
            $this->logger?->error('OracleModel audit write failed: ' . $e->getMessage());
        }
    }

    private function safeFind(array $conditions): array
    {
        try {
            $rows = $this->db->find($conditions);
            return is_array($rows) ? $rows : [];
        } catch (\Throwable $e) {
            $this->logger?->error('OracleModel safeFind failed: ' . $e->getMessage());
            return [];
        }
    }

    private function decodeJson(string $raw): ?array
    {
        if ($raw === '') {
            return null;
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : null;
    }

    private function suggestSolution(string $module, string $problem): string
    {
        return "Evaluate {$module} configuration, validate data-flow contracts, and pilot AI-assisted triage for: "
            . mb_substr($problem, 0, 120);
    }
}

/**
 * Lightweight transport helper extending BaseService so OracleModel
 * can check AI service reachability without writing cURL code inline.
 */
class OracleTransportService extends BaseService
{
    public function probeAiHealth(): array
    {
        $endpoint = rtrim($this->aiEndpoint, '/') . '/health';
        $res = $this->curlRequest($endpoint, 'GET', [], [], true);

        return [
            'endpoint'  => $this->aiEndpoint,
            'reachable' => is_array($res) && ($res['status'] ?? 0) >= 200 && ($res['status'] ?? 0) < 500,
        ];
    }
}
