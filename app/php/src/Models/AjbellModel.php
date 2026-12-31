<?php
declare(strict_types=1);

namespace App\Models;

final class AjbellModel extends CrudModel
{
    protected const TABLE = 'mod_ajbell';
    protected const FIELDS = [
        'name' => ['text', true],
    ];
}
