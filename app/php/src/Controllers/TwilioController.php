<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\TwilioModel;

final class TwilioController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new TwilioModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new TwilioModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new TwilioModel())->remove((int) ($in['id'] ?? 0)));
    }
}
