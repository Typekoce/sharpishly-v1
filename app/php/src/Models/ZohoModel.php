<?php
declare(strict_types=1);

namespace App\Models;

final class ZohoModel extends CrudModel
{
    protected const TABLE = 'mod_zoho';
    protected const FIELDS = [
        'name' => ['text', true],
    ];
}
