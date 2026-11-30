<?php

namespace App\Models;

use Throwable;

class JobApplyModel extends BaseModel
{
    public string $tbl = 'job_applications';

    public function listJobs(int $limit = 50): array
    {
        try {
            $rows = $this->db->find([
                'tbl'   => $this->tbl,
                'order' => ['id' => 'DESC'],
                'limit' => $limit,
            ]);
            return is_array($rows) ? $rows : [];
        } catch (Throwable $e) {
            if ($this->logger) {
                $this->logger->error($e->getMessage());
            }
            return [];
        }
    }

    public function createJob(array $data): int|false
    {
        $title = trim((string) ($data['title'] ?? ''));
        if ($title === '') {
            return false;
        }

        try {
            return $this->db->save($this->tbl, [
                'title'            => $title,
                'company'          => trim((string) ($data['company'] ?? 'Unknown')),
                'location'         => trim((string) ($data['location'] ?? '')),
                'apply_url'        => trim((string) ($data['apply_url'] ?? '')),
                'job_description'  => (string) ($data['job_description'] ?? ''),
                'fit_score'        => isset($data['fit_score']) ? (int) $data['fit_score'] : null,
                'missing_keywords' => (string) ($data['missing_keywords'] ?? ''),
                'cv_bullets'       => (string) ($data['cv_bullets'] ?? ''),
                'cover_letter'     => (string) ($data['cover_letter'] ?? ''),
                'screening_qa'     => (string) ($data['screening_qa'] ?? ''),
                'status'           => trim((string) ($data['status'] ?? 'reviewed')),
                'created_at'       => date('Y-m-d H:i:s'),
            ]);
        } catch (Throwable $e) {
            if ($this->logger) {
                $this->logger->error($e->getMessage());
            }
            return false;
        }
    }

    public function updateTailoring(int $id, array $fields): mixed
    {
        $allowed = [
            'fit_score',
            'missing_keywords',
            'cv_bullets',
            'cover_letter',
            'screening_qa',
            'status',
        ];

        $payload = [];
        foreach ($allowed as $key) {
            if (array_key_exists($key, $fields)) {
                $payload[$key] = $fields[$key];
            }
        }

        if (!$payload) {
            return false;
        }

        return $this->db->update($this->tbl, ['id' => $id], $payload);
    }
}