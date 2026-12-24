<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\GoModel;

final class GoController extends ToolController
{
    public function __construct()
    {
        parent::__construct();
        $this->model = new GoModel();
    }
}