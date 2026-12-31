<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\GrafanaModel;

final class GrafanaController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new GrafanaModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new GrafanaModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new GrafanaModel())->remove((int) ($in['id'] ?? 0)));
    }
}
