<?php
declare(strict_types=1);

namespace App\Models;

final class UnityModel extends CrudModel
{
    protected const TABLE = 'mod_unity';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
