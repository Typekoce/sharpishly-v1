<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\TypescriptToolModel;

final class TypescriptController extends ToolController
{
    public function __construct()
    {
        parent::__construct();
        $this->model = new TypescriptToolModel();
    }
}