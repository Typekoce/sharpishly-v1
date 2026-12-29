<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\DockerfileModel;

final class DockerfileController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new DockerfileModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new DockerfileModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new DockerfileModel())->remove((int) ($in['id'] ?? 0)));
    }
}
