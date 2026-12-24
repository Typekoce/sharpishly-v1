<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\JavaToolModel;

final class JavaController extends ApiController
{
    private JavaToolModel $tools;

    public function __construct(?JavaToolModel $tools = null)
    {
        parent::__construct();
        $this->tools = $tools ?? new JavaToolModel();
    }

    public function index(): void    { $this->handleIndex($this->tools); }
    public function show(): void     { $this->handleShow($this->tools); }
    public function build(): void    { $this->handleBuild($this->tools); }
    public function validate(): void { $this->handleValidate($this->tools); }
    public function delete(): void   { $this->handleDelete($this->tools); }
}
