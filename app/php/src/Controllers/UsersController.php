<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\UsersModel;

final class UsersController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new UsersModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new UsersModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new UsersModel())->remove((int) ($in['id'] ?? 0)));
    }
}
