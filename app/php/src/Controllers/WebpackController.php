<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\WebpackModel;

final class WebpackController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new WebpackModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new WebpackModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new WebpackModel())->remove((int) ($in['id'] ?? 0)));
    }
}
