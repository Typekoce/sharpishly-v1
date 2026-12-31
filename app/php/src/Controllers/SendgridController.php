<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\SendgridModel;

final class SendgridController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new SendgridModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new SendgridModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new SendgridModel())->remove((int) ($in['id'] ?? 0)));
    }
}
