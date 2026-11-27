<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\PhdModel;

class PhdController extends BaseController
{
    public function index(): void
    {
        $m = new PhdModel();
        $data = $m->csv([]);

        $this->json([
            'function' => __FUNCTION__,
            'model'    => __CLASS__,
            'records'  => $data['records'] ?? [],
        ]);
    }
}