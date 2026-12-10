<?php

declare(strict_types=1);

namespace App\Models;

class GrokModel extends BaseModel
{
    public string $tbl = 'grok';

    public function list(?int $id = null): array
    {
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
        $saved = $this->db->save($this->tbl, $data);
        if ($saved === false) {
            return null;
        }

        $id = is_int($saved) && $saved > 0 ? $saved : (int) ($data['id'] ?? 0);
        if ($id > 0) {
            $rows = $this->list($id);
            return $rows[0] ?? null;
        }

        return $data;
    }

    public function deleteRecord(int $id): bool
    {
        return $this->db->execute("DELETE FROM `{$this->tbl}` WHERE `id` = ?", [$id]);
    }
}