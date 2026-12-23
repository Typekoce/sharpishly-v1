<?php

declare(strict_types=1);

namespace App\Exceptions;

use RuntimeException;

class HimalayaException extends RuntimeException
{
    public readonly string $errorCode;
    public readonly int $httpStatus;

    public function __construct(string $errorCode, string $message = '', int $httpStatus = 400)
    {
        parent::__construct($message !== '' ? $message : $errorCode, $httpStatus);
        $this->errorCode = $errorCode;
        $this->httpStatus = $httpStatus;
    }
}
