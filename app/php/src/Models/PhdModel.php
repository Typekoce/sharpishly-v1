<?php

namespace App\Models;

use App\Services\dBug;
use App\Services\CsvToPhpConverter;


class PhdModel extends BaseModel {

    public function csv($data){

        try {
            $file = $this->storage('phd/funding/csv/ukri.csv');

            if(file_exists($file)){
                //$rs = file_get_contents($file);
                $csv = new CsvToPhpConverter();
                $data['records'] = $csv->convertFile($file);
            }

        } catch( \Exception $e){
            $msg = $e->getErrorMessage();
            $data['records']['error'] = $msg;
        }
        
        return $data;
    }

}