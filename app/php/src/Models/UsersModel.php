<?php
declare(strict_types=1);

namespace App\Models;

final class UsersModel extends CrudModel
{
    protected const TABLE = 'mod_users';
    protected const FIELDS = [
        'name' => ['text', true],
    ];
}
