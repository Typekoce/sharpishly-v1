<?php
declare(strict_types=1);

namespace App\Models;

final class SendgridModel extends CrudModel
{
    protected const TABLE = 'mod_sendgrid';
    protected const FIELDS = [
        'name' => ['text', false],
    ];
}
