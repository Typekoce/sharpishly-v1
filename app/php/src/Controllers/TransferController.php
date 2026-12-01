<?php

namespace App\Controllers;

use App\Services\dBug;

class TransferController extends BaseController {

    public function index(){
        $job = "storage/audio/queued/audio_20261201_102507_ce7e253f.json";
        $r = $this->job($job);
        $this->json($r);
    }

    public function job($job){

        $file = $this->location->baseDir() . $job;

        if(file_exists($file)){
            return json_decode(file_get_contents($file),TRUE);;
        } else {
            return ['error'=>'file not found'];
        }

    }}