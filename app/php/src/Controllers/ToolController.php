<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\ToolBuilderModel;

abstract class ToolController extends ApiController
{
    protected ToolBuilderModel $model;

    public function index(string $id = ''): void { $this->handleIndex($this->model); }
    public function show(): void                  { $this->handleShow($this->model); }
    public function build(): void                 { $this->handleBuild($this->model); }
    public function validate(): void              { $this->handleValidate($this->model); }
    public function delete(): void                { $this->handleDelete($this->model); }
}
