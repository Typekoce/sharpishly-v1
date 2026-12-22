<?php
declare(strict_types=1);

require_once 'bootstrap.php';

use App\Controllers\RouterController;

(new RouterController())->dispatch($_SERVER['REQUEST_URI'] ?? '/');