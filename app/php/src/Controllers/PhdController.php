<?php

namespace App\Controllers;

use App\Models\PhdModel;

class PhdController extends BaseController {

    public function index(){

        $data = [];

        $m = new PhdModel();

        $data = $m->csv($data);

        $this->json([
            'function'  => __FUNCTION__,
            'model'     => __CLASS__,
            'records'   => $data['records']
        ]);
    }

}