<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\HcmModel;

class HcmController extends BaseController
{
    public function index(): void
    {
        $query = $_GET['q'] ?? null;
        $filters = $query ? ['q' => $query, 'limit' => 25] : ['limit' => 25];

        $res = (new HcmModel())->fetchRecords($filters);

        if ($res['ok']) {
            $this->json([
                'success' => true,
                'records' => $res['data'],
            ], $res['status']);
            return;
        }

        $this->json([
            'success' => false,
            'message' => $res['message'],
        ], $res['status']);
        return;
    }
}