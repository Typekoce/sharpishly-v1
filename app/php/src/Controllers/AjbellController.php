<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\AjbellModel;

final class AjbellController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new AjbellModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new AjbellModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new AjbellModel())->remove((int) ($in['id'] ?? 0)));
    }
}
