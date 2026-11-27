<?php

declare(strict_types=1);

namespace App\Models;

use App\Services\CleanCsv;
use App\Services\CsvToPhpConverter;

class PhdModel extends BaseModel
{
    public function csv(array $data = []): array
    {
        $data['records'] = [];

        try {
            $file = $this->storage('phd/funding/csv/ukri.csv');

            if (!is_file($file) || !is_readable($file)) {
                $data['records']['error'] = "CSV file not found or unreadable: {$file}";
                return $data;
            }

            $cleaner = new CleanCsv();
            $converter = new CsvToPhpConverter();

            $cleanContent = $cleaner->cleanFile($file);
            $rows = $converter->convertString($cleanContent);

            $data['records'] = array_map(function (array $row): array {
                $funder = trim((string) ($row['Funder / scheme'] ?? ''));
                $category = trim((string) ($row['Funding category'] ?? ''));
                $bestFit = trim((string) ($row['Best fit'] ?? ''));
                $note = trim((string) ($row['Key correction / note'] ?? ''));
                $url = trim((string) ($row['Direct funding page'] ?? ''));

                $summaryParts = array_filter([
                    $funder,
                    $category ? "[{$category}]" : '',
                    $bestFit ? "— {$bestFit}" : '',
                    $note ? "({$note})" : '',
                ]);

                $row['description'] = implode(' ', $summaryParts);
                $row['link'] = $url !== '' ? $url : ($funder !== '' ? $funder : 'View scheme');

                return $row;
            }, $rows);
        } catch (\Throwable $e) {
            $data['records']['error'] = $e->getMessage();
        }

        return $data;
    }
}