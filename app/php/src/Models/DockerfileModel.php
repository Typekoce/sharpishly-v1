<?php
declare(strict_types=1);

namespace App\Models;

final class DockerfileModel extends CrudModel
{
    protected const TABLE = 'mod_dockerfile';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
