<?php
declare(strict_types=1);

namespace App\Models;

final class GrafanaModel extends CrudModel
{
    protected const TABLE = 'mod_grafana';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
