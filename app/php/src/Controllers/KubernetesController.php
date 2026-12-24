<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\KubernetesToolModel;

final class KubernetesController extends ApiController
{
    private KubernetesToolModel $tools;

    public function __construct(?KubernetesToolModel $tools = null)
    {
        parent::__construct();
        $this->tools = $tools ?? new KubernetesToolModel();
    }

    public function index(): void    { $this->handleIndex($this->tools); }
    public function show(): void     { $this->handleShow($this->tools); }
    public function build(): void    { $this->handleBuild($this->tools); }
    public function validate(): void { $this->handleValidate($this->tools); }
    public function delete(): void   { $this->handleDelete($this->tools); }
}
