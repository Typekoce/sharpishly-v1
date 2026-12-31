<?php
declare(strict_types=1);

namespace App\Models;

final class TwilioModel extends CrudModel
{
    protected const TABLE = 'mod_twilio';
    protected const FIELDS = [
        'name' => ['text', true],
    ];
}
