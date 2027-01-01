<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\SassModel;

final class SassController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new SassModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new SassModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new SassModel())->remove((int) ($in['id'] ?? 0)));
    }
}
