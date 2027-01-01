<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\JqueryModel;

final class JqueryController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new JqueryModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new JqueryModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new JqueryModel())->remove((int) ($in['id'] ?? 0)));
    }
}
