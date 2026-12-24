<?php
declare(strict_types=1);

namespace App\Exceptions;

use RuntimeException;

final class ToolNotFoundException extends RuntimeException {}
final class ToolValidationException extends RuntimeException {}