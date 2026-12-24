<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\RustModel;

final class RustController extends ToolController
{
    public function __construct()
    {
        parent::__construct();
        $this->model = new RustModel();
    }
}