<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/** Shared list, add and remove for baked modules. */
abstract class CrudModel extends BaseModel
{
    protected const TABLE = '';
    protected const FIELDS = []; // name => [type, required]

    public function all(): array
    {
        $rows = $this->read(['tbl' => static::TABLE, 'order' => ['id' => 'DESC'], 'limit' => 50]);
        if (isset($rows['error'])) {
            throw new RuntimeException('Could not read the database');
        }
        return $rows;
    }

    public function add(array $input): bool
    {
        $row = [];
        foreach (static::FIELDS as $name => [$type, $required]) {
            $value = $input[$name] ?? '';
            if ($type === 'checkbox') {
                $row[$name] = empty($value) ? 0 : 1;
                if ($required && !$row[$name]) {
                    throw new RuntimeException("{$name} must be ticked");
                }
                continue;
            }
            $value = is_scalar($value) ? trim((string) $value) : '';
            if ($value === '') {
                if ($required) {
                    throw new RuntimeException("{$name} is required");
                }
                $row[$name] = null;
                continue;
            }
            $valid = match ($type) {
                'number' => is_numeric($value),
                'email'  => filter_var($value, FILTER_VALIDATE_EMAIL) !== false,
                'date'   => preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value) === 1,
                'text'   => strlen($value) <= 255,
                default  => strlen($value) <= 60000,
            };
            if (!$valid) {
                throw new RuntimeException("{$name} is not valid");
            }
            $row[$name] = $value;
        }
        $saved = $this->update(static::TABLE, $row);
        if (is_array($saved) || $saved === false) {
            throw new RuntimeException('Could not save. See the server log.');
        }
        return true;
    }

    public function remove(int $id): bool
    {
        // BaseModel::delete() only selects rows, so delete here.
        return $this->db->execute('DELETE FROM `' . static::TABLE . '` WHERE id = ?', [$id]);
    }
}
