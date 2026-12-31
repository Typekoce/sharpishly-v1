<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\PrometheusModel;

final class PrometheusController extends AdminController
{
    public function list(): void
    {
        $this->run('GET', fn() => (new PrometheusModel())->all());
    }

    public function save(): void
    {
        $this->run('POST', fn(array $in) => (new PrometheusModel())->add($in));
    }

    public function delete(): void
    {
        $this->run('POST', fn(array $in) => (new PrometheusModel())->remove((int) ($in['id'] ?? 0)));
    }
}
