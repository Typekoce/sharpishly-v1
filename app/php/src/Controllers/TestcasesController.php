<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\TestcasesModel;

final class TestcasesController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new TestcasesModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new TestcasesModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new TestcasesModel())->remove((int) ($in['id'] ?? 0)));
    }
}
