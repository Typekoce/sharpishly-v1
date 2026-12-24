<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\GoToolModel;

final class GoController extends ApiController
{
    private GoToolModel $tools;

    public function __construct(?GoToolModel $tools = null)
    {
        parent::__construct();
        $this->tools = $tools ?? new GoToolModel();
    }

    public function index(): void    { $this->handleIndex($this->tools); }
    public function show(): void     { $this->handleShow($this->tools); }
    public function build(): void    { $this->handleBuild($this->tools); }
    public function validate(): void { $this->handleValidate($this->tools); }
    public function delete(): void   { $this->handleDelete($this->tools); }
}
