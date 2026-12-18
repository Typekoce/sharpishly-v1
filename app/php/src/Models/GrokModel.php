<?php

declare(strict_types=1);

namespace App\Models;

use RuntimeException;

class GrokModel extends BaseModel
{
    public string $tbl = 'grok';

    private bool $schemaChecked = false;

    public function ensureTable(): void
    {
        if ($this->schemaChecked) {
            return;
        }

        $this->db->createTable($this->tbl, [
            'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
            'title'       => 'VARCHAR(255) NOT NULL',
            'description' => 'TEXT NULL DEFAULT NULL',
            'pref'        => 'LONGTEXT NULL DEFAULT NULL',
            'status'      => 'VARCHAR(50) DEFAULT "pending"',
            'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
            'updated_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
        ]);

        $this->schemaChecked = true;
    }

    public function list(?int $id = null): array
    {
        $this->ensureTable();

        $query = [
            'tbl'   => $this->tbl,
            'order' => ['id' => 'DESC'],
        ];

        if ($id !== null && $id > 0) {
            $query['where'] = ['id' => $id];
        }

        return $this->db->find($query);
    }

    public function saveRecord(array $data): ?array
    {
        $this->ensureTable();

        $payload = $this->normalizeRecordData($data);
        $saved = $this->db->save($this->tbl, $payload);

        if ($saved === false) {
            throw new RuntimeException("Failed to persist record to '{$this->tbl}'.");
        }

        $id = is_int($saved) && $saved > 0 ? $saved : (int) ($payload['id'] ?? 0);
        if ($id > 0) {
            $rows = $this->list($id);
            return $rows[0] ?? null;
        }

        return $payload;
    }

    public function deleteRecord(int $id): bool
    {
        $this->ensureTable();

        return $this->db->execute("DELETE FROM `{$this->tbl}` WHERE `id` = ?", [$id]);
    }

    private function normalizeRecordData(array $data): array
    {
        $record = [];

        if (!empty($data['id']) && (int) $data['id'] > 0) {
            $record['id'] = (int) $data['id'];
        }

        if (array_key_exists('title', $data)) {
            $record['title'] = mb_substr(trim((string) $data['title']), 0, 255);
        }

        if (array_key_exists('description', $data)) {
            $record['description'] = (string) $data['description'];
        }

        if (array_key_exists('pref', $data)) {
            $record['pref'] = $data['pref'] === null ? '' : (string) $data['pref'];
        }

        if (array_key_exists('status', $data) && trim((string) $data['status']) !== '') {
            $record['status'] = trim((string) $data['status']);
        }

        return $record;
    }
}