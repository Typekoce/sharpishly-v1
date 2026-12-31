<?php
declare(strict_types=1);

namespace App\Models;

final class NurelicModel extends CrudModel
{
    protected const TABLE = 'mod_nurelic';
    protected const FIELDS = [
        'name' => ['text', true],
    ];
}
