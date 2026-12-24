<?php
declare(strict_types=1);

namespace App\Controllers;

class RouterController extends BaseController
{
    private const MAX_PARAMS = 8;
    private const TOOL_SLUGS = ['typescript', 'go', 'rust', 'java', 'kubernetes'];

    private array $aliases = [
        'upload' => ['Upload', 'index'],
    ];

    public function dispatch(string $requestUri): void
    {
        $segments = $this->parseSegments($requestUri);
        [$controllerBase, $methodName, $rawParams] = $this->resolveRoute($segments);
        $params = $this->sanitizeParams($rawParams);

        $className = "App\\Controllers\\{$controllerBase}Controller";
        if (!class_exists($className)) {
            $this->json(['error' => "Controller '{$className}' not found"], 404);
        }

        $controller = new $className();
        if (!method_exists($controller, $methodName)) {
            $this->json(['error' => "Method '{$methodName}' not found in {$className}"], 404);
        }

        $controller->{$methodName}(...$params);
    }

    /** @return list<string> */
    private function parseSegments(string $requestUri): array
    {
        $path = parse_url($requestUri, PHP_URL_PATH) ?? '/';
        $parts = array_values(array_filter(explode('/', trim($path, '/'))));

        if (isset($parts[0]) && ($parts[0] === 'php' || $parts[0] === 'api')) {
            array_shift($parts);
        }

        return $parts;
    }

    /** @return array{0: string, 1: string, 2: list<string>} */
    private function resolveRoute(array $parts): array
    {
        $slug = $parts[0] ?? 'home';

        if (isset($this->aliases[$slug])) {
            [$controllerBase, $methodName] = $this->aliases[$slug];
            return [$controllerBase, $methodName, array_slice($parts, 1)];
        }

        if (in_array($slug, self::TOOL_SLUGS, true) && ($parts[1] ?? null) === 'tools') {
            return [
                ucfirst($slug),
                $parts[2] ?? 'index',
                array_slice($parts, 3),
            ];
        }

        return [
            ucfirst($slug),
            $parts[1] ?? 'index',
            array_slice($parts, 2),
        ];
    }

    /** @return list<string> */
    private function sanitizeParams(array $params): array
    {
        if (count($params) > self::MAX_PARAMS) {
            $this->json(['error' => 'Too many URL parameters.'], 404);
        }

        $clean = [];
        foreach ($params as $param) {
            $decoded = rawurldecode((string) $param);
            if (
                $decoded === '.' ||
                $decoded === '..' ||
                preg_match('/^[A-Za-z0-9_.\-]{1,64}$/', $decoded) !== 1
            ) {
                $this->json(['error' => 'Invalid URL parameter.'], 404);
            }
            $clean[] = $decoded;
        }

        return $clean;
    }
}