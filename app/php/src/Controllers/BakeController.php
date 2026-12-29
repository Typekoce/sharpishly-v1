<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\BakeModel;

final class BakeController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new BakeModel())->history());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in, int $userId) => (new BakeModel())->bake($in, $userId));
    }
}
