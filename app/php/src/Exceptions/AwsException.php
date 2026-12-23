<?php

declare(strict_types=1);

namespace App\Exceptions;

use RuntimeException;

class AwsException extends RuntimeException
{
    public readonly string $awsCode;
    public readonly int $httpStatus;

    public function __construct(string $awsCode, string $message = '', int $httpStatus = 400)
    {
        parent::__construct($message !== '' ? $message : $awsCode, $httpStatus);
        $this->awsCode = $awsCode;
        $this->httpStatus = $httpStatus;
    }
}
