<?php

namespace App\Models;

class HcmModel extends BaseModel
{
    public string $tbl = 'hcm_records';
    protected string $auditTbl = 'hcm_audit_logs';

    public const DEPARTMENTS = [
        'DEPT-ENG' => 'Product Engineering',
        'DEPT-PAY' => 'Global Payroll & Comp',
        'DEPT-OPS' => 'People Operations',
        'DEPT-COM' => 'Commercial & GTM',
    ];

    public function bootstrap(): array
    {
        $records = $this->readRecords();
        if (empty($records)) {
            $this->seedDefaults();
            $records = $this->readRecords();
        }

        return [
            'departments' => self::DEPARTMENTS,
            'records'     => $records,
            'auditLogs'   => $this->readAuditLogs(),
        ];
    }

    public function readRecords(): array
    {
        $rows = $this->read([
            'tbl'   => $this->tbl,
            'order' => ['id' => 'DESC'],
        ]);

        if (!is_array($rows) || !empty($rows['error'])) {
            return [];
        }

        return array_map([$this, 'hydrateRecord'], $rows);
    }

    public function readAuditLogs(int $limit = 50): array
    {
        $rows = $this->read([
            'tbl'   => $this->auditTbl,
            'order' => ['id' => 'DESC'],
            'limit' => $limit,
        ]);

        return (is_array($rows) && empty($rows['error'])) ? $rows : [];
    }

    public function upsertRecord(array $data): array
    {
        $deptId = (string) ($data['department_id'] ?? $data['departmentId'] ?? 'DEPT-OPS');
        $code   = trim((string) ($data['record_code'] ?? $data['id'] ?? ''));
        $title  = trim((string) ($data['title'] ?? ''));

        if ($code === '' || $title === '') {
            return ['error' => true, 'message' => 'record_code and title are required.'];
        }

        $existing = $this->db->find([
            'tbl'   => $this->tbl,
            'where' => ['record_code' => $code],
            'limit' => 1,
        ]);

        $save = [
            'record_code'     => $code,
            'domain'          => (string) ($data['domain'] ?? 'release'),
            'title'           => $title,
            'department_id'   => $deptId,
            'department_name' => self::DEPARTMENTS[$deptId] ?? 'People Operations',
            'status'          => (string) ($data['status'] ?? 'Active'),
            'effective_date'  => (string) ($data['effective_date'] ?? $data['date'] ?? date('Y-m-d')),
            'risk_score'      => max(1, min(5, (int) ($data['risk_score'] ?? $data['riskScore'] ?? 1))),
            'meta_json'       => json_encode($data['meta'] ?? [], JSON_UNESCAPED_UNICODE),
            'bookmarked'      => (int) ($data['bookmarked'] ?? 0),
        ];

        if (!empty($existing[0]['id'])) {
            $save['id'] = (int) $existing[0]['id'];
        }

        return $this->update($this->tbl, $save);
    }

    public function toggleBookmark(string $code): array
    {
        $existing = $this->db->find([
            'tbl'   => $this->tbl,
            'where' => ['record_code' => $code],
            'limit' => 1,
        ]);

        if (empty($existing[0])) {
            return ['error' => true, 'message' => 'Record not found.'];
        }

        $row = $existing[0];
        return $this->update($this->tbl, [
            'id'         => (int) $row['id'],
            'bookmarked' => empty($row['bookmarked']) ? 1 : 0,
        ]);
    }

    public function validateAndLogPayload(string $source, string $rawPayload): array
    {
        $parsed  = $this->parsePayload($rawPayload);
        $records = $parsed['records'];
        $errors  = $parsed['errors'];

        if (empty($errors)) {
            $workerCodes = array_column(
                array_filter($this->readRecords(), static fn(array $r): bool => $r['domain'] === 'worker'),
                'record_code'
            );

            foreach ($records as $i => $item) {
                foreach ($this->validateItem($item, $workerCodes) as $err) {
                    $errors[] = 'Item #' . ($i + 1) . ": {$err}";
                }
            }
        }

        $valid   = empty($errors);
        $entity  = (string) ($records[0]['workerId'] ?? $records[0]['eventType'] ?? 'BATCH');
        $message = $valid
            ? 'Validated ' . count($records) . ' record(s) and staged for downstream sync.'
            : $errors[0];

        $this->update($this->auditTbl, [
            'source'  => $source,
            'entity'  => $entity,
            'status'  => $valid ? 'Success' : 'Error',
            'message' => $message,
        ]);

        return [
            'valid'     => $valid,
            'errors'    => $errors,
            'message'   => $message,
            'auditLogs' => $this->readAuditLogs(),
        ];
    }

    public function triagePrompt(string $workerCode, string $prompt): array
    {
        $lower = mb_strtolower($prompt);
        $worker = $this->findByCode($workerCode);

        $rules = [
            ['keywords' => ['dispute', 'harassment', 'pay cut', 'salary deduction', 'grievance', 'confidential'], 'cat' => 'Sensitive / Escalated HR Case', 'type' => 'HUMAN_SPECIALIST_ESCALATION', 'policy' => 'POL-COMP-02', 'route' => 'Route to Human HR / Payroll Specialist'],
            ['keywords' => ['leave', 'carry', 'absence', 'holiday'], 'cat' => 'Absence & Leave Carryover', 'type' => 'ABSENCE_CARRYOVER_REQUEST', 'policy' => 'POL-LEAVE-04', 'route' => 'Manager Approval Required'],
            ['keywords' => ['transfer', 'cost', 'assignment', 'manager'], 'cat' => 'Assignment & Cost-Center Transfer', 'type' => 'ASSIGNMENT_TRANSFER_PAYLOAD', 'policy' => 'POL-ASG-09', 'route' => 'Manager + Payroll Sync Validation'],
        ];

        $matched = ['cat' => 'General HR Inquiry', 'type' => 'HR_SERVICE_REQUEST', 'policy' => 'POL-LEAVE-04', 'route' => 'Auto-Triage Eligible (Standard SLA)'];
        foreach ($rules as $rule) {
            foreach ($rule['keywords'] as $kw) {
                if (str_contains($lower, $kw)) {
                    $matched = $rule;
                    break 2;
                }
            }
        }

        $requesterName = $worker ? trim(explode('—', $worker['title'])[0]) : 'Priya Nair';
        $deptId        = $worker['department_id'] ?? 'DEPT-ENG';

        return [
            'category'     => $matched['cat'],
            'escalation'   => $matched['route'],
            'citedPolicy'  => $matched['policy'],
            'draftPayload' => [
                'requestId'         => 'REQ-' . random_int(10000, 99999),
                'ticketType'        => $matched['type'],
                'category'          => $matched['cat'],
                'requesterWorkerId' => $workerCode,
                'requesterName'     => $requesterName,
                'departmentId'      => $deptId,
                'policyCitation'    => $matched['policy'],
                'summary'           => mb_substr($prompt, 0, 140),
                'routing'           => $matched['route'],
            ],
        ];
    }

    public function seedDefaults(): void
    {
        $seeds = [
            ['record_code' => 'WRK-1001', 'domain' => 'worker', 'title' => 'Priya Nair — Principal Platform Engineer', 'department_id' => 'DEPT-ENG', 'status' => 'Active', 'effective_date' => '2024-03-11', 'risk_score' => 2, 'bookmarked' => 1, 'meta' => ['assignmentNumber' => 'ASG-88412', 'location' => 'Manchester, UK']],
            ['record_code' => 'WRK-1002', 'domain' => 'worker', 'title' => 'Mateusz Kowalski — Senior Payroll Specialist', 'department_id' => 'DEPT-PAY', 'status' => 'Active', 'effective_date' => '2023-09-01', 'risk_score' => 3, 'bookmarked' => 0, 'meta' => ['assignmentNumber' => 'ASG-88109', 'location' => 'London, UK']],
            ['record_code' => 'ABS-301', 'domain' => 'absence', 'title' => 'Annual Leave — Priya Nair (5 days)', 'department_id' => 'DEPT-ENG', 'status' => 'Approved', 'effective_date' => '2026-12-14', 'risk_score' => 2, 'bookmarked' => 0, 'meta' => ['workerId' => 'WRK-1001', 'days' => 5]],
            ['record_code' => 'CMP-502', 'domain' => 'comp', 'title' => 'Cost-Center Allowance Sync — DEPT-PAY', 'department_id' => 'DEPT-PAY', 'status' => 'Rejected (Validation)', 'effective_date' => '2026-12-05', 'risk_score' => 5, 'bookmarked' => 0, 'meta' => ['workerId' => 'WRK-1002', 'deltaAmount' => -450, 'currency' => '']],
            ['record_code' => 'POL-LEAVE-04', 'domain' => 'policy', 'title' => 'POL-LEAVE-04: Annual Leave & Q1 Carryover Policy', 'department_id' => 'DEPT-OPS', 'status' => 'Published', 'effective_date' => '2026-04-01', 'risk_score' => 2, 'bookmarked' => 1, 'meta' => ['clause' => 'Up to 5 unused days may carry over into Q1 with manager sign-off.']],
            ['record_code' => 'REL-26Q1-02', 'domain' => 'release', 'title' => '26Q1 · Payroll Element & Currency Strict Schema Guard', 'department_id' => 'DEPT-PAY', 'status' => 'High Risk · In Review', 'effective_date' => '2026-02-14', 'risk_score' => 5, 'bookmarked' => 1, 'meta' => ['regressionSuite' => 'REG-PAY-ELEMENT-09', 'signOff' => 'Pending Payroll Lead']],
        ];

        foreach ($seeds as $seed) {
            $this->upsertRecord($seed);
        }
    }

    private function findByCode(string $code): ?array
    {
        $rows = $this->db->find(['tbl' => $this->tbl, 'where' => ['record_code' => $code], 'limit' => 1]);
        return !empty($rows[0]) ? $this->hydrateRecord($rows[0]) : null;
    }

    private function hydrateRecord(array $row): array
    {
        $row['meta'] = json_decode((string) ($row['meta_json'] ?? '{}'), true) ?: [];
        return $row;
    }

    private function parsePayload(string $raw): array
    {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return ['records' => [], 'errors' => ['Payload is empty.']];
        }

        if (!str_starts_with($trimmed, '{') && !str_starts_with($trimmed, '[')) {
            $lines = array_values(array_filter(array_map('trim', explode("\n", $trimmed))));
            if (count($lines) < 2) {
                return ['records' => [], 'errors' => ['CSV requires header and data row.']];
            }
            $headers = array_map('trim', str_getcsv($lines[0]));
            $records = [];
            foreach (array_slice($lines, 1) as $line) {
                $vals = array_map('trim', str_getcsv($line));
                $records[] = array_combine($headers, array_pad($vals, count($headers), '')) ?: [];
            }
            return ['records' => $records, 'errors' => []];
        }

        $decoded = json_decode($trimmed, true);
        if (!is_array($decoded)) {
            return ['records' => [], 'errors' => ['Malformed JSON payload.']];
        }

        return ['records' => array_is_list($decoded) ? $decoded : [$decoded], 'errors' => []];
    }

    private function validateItem(array $rec, array $workerCodes): array
    {
        $errs = [];
        $workerId = (string) ($rec['workerId'] ?? '');
        if ($workerId === '' || !in_array($workerId, $workerCodes, true)) {
            $errs[] = "Unknown or missing workerId '{$workerId}'.";
        }
        $deptId = (string) ($rec['departmentId'] ?? '');
        if (!isset(self::DEPARTMENTS[$deptId])) {
            $errs[] = "Invalid departmentId '{$deptId}'.";
        }
        if (isset($rec['effectiveDate']) && !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $rec['effectiveDate'])) {
            $errs[] = "Invalid effectiveDate '{$rec['effectiveDate']}'.";
        }
        if (isset($rec['deltaAmount']) && is_numeric($rec['deltaAmount']) && (float) $rec['deltaAmount'] < 0) {
            if (!preg_match('/^[A-Z]{3}$/', trim((string) ($rec['currency'] ?? '')))) {
                $errs[] = 'Negative deltaAmount requires 3-letter ISO currency code.';
            }
        }
        if (isset($rec['days']) && is_numeric($rec['days']) && ((float) $rec['days'] <= 0 || (float) $rec['days'] > 15)) {
            $errs[] = "Absence days '{$rec['days']}' outside 1–15 day bound.";
        }
        return $errs;
    }
}