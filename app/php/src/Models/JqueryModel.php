<?php
declare(strict_types=1);

namespace App\Models;

final class JqueryModel extends CrudModel
{
    protected const TABLE = 'mod_jquery';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
