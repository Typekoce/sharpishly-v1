<?php
declare(strict_types=1);

namespace App\Models;

final class SassModel extends CrudModel
{
    protected const TABLE = 'mod_sass';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
