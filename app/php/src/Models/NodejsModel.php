<?php
declare(strict_types=1);

namespace App\Models;

final class NodejsModel extends CrudModel
{
    protected const TABLE = 'mod_nodejs';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
