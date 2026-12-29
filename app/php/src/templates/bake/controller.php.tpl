<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\__NAME__Model;

final class __NAME__Controller extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new __NAME__Model())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new __NAME__Model())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new __NAME__Model())->remove((int) ($in['id'] ?? 0)));
    }
}
