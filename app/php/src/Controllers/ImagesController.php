<?php

namespace App\Controllers;

class ImagesController extends BaseController
{
    private const MIME_TYPES = [
        'gif'  => 'image/gif',
        'jpg'  => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png'  => 'image/png',
        'webp' => 'image/webp',
        'svg'  => 'image/svg+xml',
    ];

    public function image($site = '',$folder = '', $img = ''): void
    {
        $cleanPath = $site . "/" . $folder . "/" . $img;

        $fullPath = rtrim($this->location->baseDir(), '/') . '/app/php/src/views/' . $cleanPath;
        $ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));

        if (!is_file($fullPath) || !isset(self::MIME_TYPES[$ext])) {
            http_response_code(404);
            echo 'Not found';
            return;
        }

        header('Content-Type: ' . self::MIME_TYPES[$ext]);
        header('Content-Length: ' . filesize($fullPath));
        readfile($fullPath);
        exit;
    }
}