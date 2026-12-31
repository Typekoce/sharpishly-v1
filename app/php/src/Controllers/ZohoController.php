<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\ZohoModel;

final class ZohoController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new ZohoModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new ZohoModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new ZohoModel())->remove((int) ($in['id'] ?? 0)));
    }
}
