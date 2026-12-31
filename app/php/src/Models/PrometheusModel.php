<?php
declare(strict_types=1);

namespace App\Models;

final class PrometheusModel extends CrudModel
{
    protected const TABLE = 'mod_prometheus';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
