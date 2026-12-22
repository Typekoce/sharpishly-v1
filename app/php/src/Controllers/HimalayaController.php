<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\TestModel;

class HimalayaController extends BaseController
{
    public $model;

    public function __construct()
    {
        parent::__construct();
        $this->model = new TestModel();
    }



    public function read(): void
    {
        //
        var_dump($this->model);
    }


}