<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\UnityModel;

final class UnityController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new UnityModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new UnityModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new UnityModel())->remove((int) ($in['id'] ?? 0)));
    }
}
