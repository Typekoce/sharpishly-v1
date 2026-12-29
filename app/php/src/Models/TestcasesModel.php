<?php
declare(strict_types=1);

namespace App\Models;

final class TestcasesModel extends CrudModel
{
    protected const TABLE = 'mod_testcases';
    protected const FIELDS = [
        'title' => ['text', true],
        'feature' => ['text', true],
        'scenario' => ['textarea', true],
        'expected' => ['textarea', true],
        'test_file' => ['text', false],
        'passing' => ['checkbox', false],
        'refactored' => ['checkbox', false],
        'notes' => ['text', false],
    ];
}
