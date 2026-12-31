<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\NurelicModel;

final class NurelicController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new NurelicModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new NurelicModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new NurelicModel())->remove((int) ($in['id'] ?? 0)));
    }
}
