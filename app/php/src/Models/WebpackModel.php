<?php
declare(strict_types=1);

namespace App\Models;

final class WebpackModel extends CrudModel
{
    protected const TABLE = 'mod_webpack';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
