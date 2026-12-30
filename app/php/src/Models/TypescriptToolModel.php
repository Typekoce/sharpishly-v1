<?php
declare(strict_types=1);

namespace App\Models;

final class TypescriptToolModel extends ToolBuilderModel
{
    protected string $ext = 'ts';
    protected string $dir = 'ts-tools';
    protected array $templates = [
        'stdio_tool' => 'STDIN/STDOUT JSON server tool',
        'http_tool'  => 'Fetch-based REST client tool',
    ];

protected function filePath(string $name): string
{
    return $this->outputDir . '/' . $name . '.ts';
}

public function catalog(): array
{
    $files = glob($this->outputDir . '/*.ts') ?: [];
    return [
        'extension' => $this->ext,
        'templates' => $this->templates,
        'tools'     => array_map(static fn(string $f): string => basename($f, '.ts'), $files),
    ];
}

    private string $outputDir;

    public function __construct(?string $outputDir = null)
    {
        parent::__construct();
        $this->outputDir = $outputDir ?? dirname(__DIR__, 2) . '/storage/ts-tools';
    }

    /** @return array<string, string> */
    public function templates(): array
    {
        return $this->templates;
    }

    /** @return list<string> */
    public function listBuilt(): array
    {
        if (!is_dir($this->outputDir)) {
            return [];
        }

        $files = glob($this->outputDir . '/*.ts') ?: [];
        return array_map(static fn(string $path): string => basename($path, '.ts'), $files);
    }

    /** @return array<string, mixed>|null */
    public function read(mixed $name): ?array
    {
        $path = $this->resolvePath((string) $name);
        if ($path === null || !is_file($path)) {
            return null;
        }

        return [
            'name' => basename($path, '.ts'),
            'path' => $path,
            'source' => (string) file_get_contents($path),
        ];
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function build(array $input): array
    {
        $name = (string) ($input['name'] ?? '');
        $template = (string) ($input['template'] ?? 'stdio_tool');
        $rawDesc = (string) ($input['description'] ?? 'Generated server tool');
        $description = trim((string) preg_replace('/\s+/', ' ', $rawDesc));
        $params = $this->normalizeParams($input['params'] ?? []);

        $path = $this->resolvePath($name);
        if ($path === null) {
            return ['ok' => false, 'error' => 'Name must match [a-z][a-z0-9_]{1,63}'];
        }

        if (!isset($this->templates[$template])) {
            return ['ok' => false, 'error' => 'Unknown template'];
        }

        $this->ensureDir($this->outputDir);

        $code = $this->compile($name, $template, $description, $params);
        $tmp = $path . '.tmp.' . bin2hex(random_bytes(4));

        if (file_put_contents($tmp, $code, LOCK_EX) === false || !rename($tmp, $path)) {
            @unlink($tmp);
            return ['ok' => false, 'error' => 'Failed to write TypeScript tool'];
        }

        return [
            'ok' => true,
            'name' => $name,
            'template' => $template,
            'file' => basename($path),
        ];
    }

    /** @return array<string, mixed> */
    public function validateSyntax(string $name): array
    {
        $path = $this->resolvePath($name);
        if ($path === null || !is_file($path)) {
            return ['ok' => false, 'error' => 'Tool not found'];
        }

        // Compile inside the ts-builder container, which mounts storage/ts-tools at /work.
        [$code, $output] = (new DockerModel())->exec('ts-builder', [
            '/opt/ts/node_modules/.bin/tsc', '--noEmit', '--strict', '--target', 'ES2022',
            '--module', 'NodeNext', '--typeRoots', '/opt/ts/node_modules/@types',
            '--types', 'node', '/work/' . basename($path),
        ]);

        return [
            'ok' => $code === 0,
            'checked' => 'tsc (docker)',
            'output' => trim($output),
        ];
    }

    // /** @return array{ok:bool,name:string,output:string} */
    // public function deploy(string $name): array
    // {
    //     $path = $this->resolvePath($name);
    //     if ($path === null) {
    //         throw new \InvalidArgumentException('Name must match [a-z][a-z0-9_]{1,63}');
    //     }
    //     if (!is_file($path)) {
    //         throw new \RuntimeException('Tool not found');
    //     }

    //     $flags = [
    //         '/opt/ts/node_modules/.bin/tsc',
    //         '--strict', '--target', 'ES2022',
    //         '--module', 'NodeNext', '--moduleResolution', 'NodeNext',
    //         '--typeRoots', '/opt/ts/node_modules/@types', '--types', 'node',
    //     ];
    //     [$code, $output] = (new DockerModel())->exec('ts-builder', [
    //         ...$flags, '--outDir', '/work/dist', '/work/' . basename($path),
    //     ]);

    //     if ($code !== 0) {
    //         throw new \RuntimeException('Compile failed: ' . trim($output));
    //     }

    //     return ['ok' => true, 'name' => $name, 'output' => "/work/dist/{$name}.js"];
    // }

    /** @return array{ok:bool,name:string,output:string,error?:string,stage?:string} */
    public function deploy(string $name): array
    {
        $path = $this->resolvePath($name);
        if ($path === null) {
            throw new \InvalidArgumentException('Name must match [a-z][a-z0-9_]{1,63}');
        }
        if (!is_file($path)) {
            throw new \InvalidArgumentException('Tool not found');
        }

        $docker = new DockerModel();

        // 1. Compile inside ts-builder (storage/ts-tools is mounted at /work).
        [$code, $output] = $docker->exec('ts-builder', [
            '/opt/ts/node_modules/.bin/tsc',
            '--strict', '--target', 'ES2022',
            '--module', 'NodeNext', '--moduleResolution', 'NodeNext',
            '--typeRoots', '/opt/ts/node_modules/@types', '--types', 'node',
            '--outDir', '/work/dist', '/work/' . basename($path),
        ]);

        if ($code !== 0) {
            return [
                'ok' => false,
                'name' => $name,
                'stage' => 'compile',
                'error' => 'Compile failed.',
                'output' => trim($output),
            ];
        }

        // 2. Run the compiled tool. Generated tools export run(input), so call it
        //    with an empty input and print the JSON result. Dynamic import()
        //    works whether tsc emitted CommonJS or ESM.
        $script = <<<'JS'
const m = await import(process.argv[1]);
const run = m.run ?? m.default?.run;
if (typeof run !== 'function') throw new Error('Tool does not export run()');
const result = await run({});
console.log(JSON.stringify(result, null, 2));
JS;

        [$code, $output] = $docker->exec('ts-builder', [
            'timeout', '10',
            'node', '--input-type=module', '-e', $script,
            "/work/dist/{$name}.js",
        ]);

        return [
            'ok' => $code === 0,
            'name' => $name,
            'stage' => 'run',
            'error' => $code === 0 ? null : ($code === 124 ? 'Tool timed out after 10s.' : "Tool exited with code {$code}."),
            'output' => trim($output),
        ];
    }

    public function deleteTool(string $name): bool
    {
        $path = $this->resolvePath($name);
        if ($path === null || !is_file($path)) {
            return false;
        }

        return unlink($path);
    }

    protected function compile(string $name, string $template, string $desc, array $params): string
    {
        $typeName = str_replace(' ', '', ucwords(str_replace('_', ' ', $name))) . 'Input';
        $fields = implode("\n  ", array_map(
            static fn(array $p): string => "{$p['name']}?: {$p['type']};",
            $params
        ));
        $escapedDesc = addslashes($desc);

        $body = $template === 'http_tool'
            ? "  const url = process.env.TOOL_ENDPOINT ?? 'http://127.0.0.1:8080';\n  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });\n  return { ok: res.ok, status: res.status, data: await res.json() };"
            : "  return { ok: true, tool: '{$name}', input };";

        return <<<TS
// Generated by TypescriptController — {$escapedDesc}
export interface {$typeName} {
  {$fields}
}

export const toolMeta = {
  name: '{$name}',
  description: '{$escapedDesc}',
} as const;

export async function run(input: {$typeName}): Promise<unknown> {
{$body}
}
TS;
    }

    protected function lintCmd(string $file): ?string
    {
        return '/opt/ts/node_modules/.bin/tsc --noEmit --strict --target ES2022 --module NodeNext '
            . escapeshellarg($file);
    }

    private function resolvePath(string $name): ?string
    {
        if (preg_match('/^[a-z][a-z0-9_]{1,63}$/', $name) !== 1) {
            return null;
        }
        return $this->outputDir . '/' . $name . '.ts';
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir)) {
            mkdir($dir, 0750, true);
        }
    }

    /**
     * @param mixed $raw
     * @return list<array{name:string,type:string}>
     */
    private function normalizeParams(mixed $raw): array
    {
        if (!is_array($raw)) {
            return [];
        }

        $allowedTypes = ['string', 'number', 'boolean', 'Record<string, unknown>'];
        $clean = [];
        $seen = [];

        foreach ($raw as $item) {
            if (!is_array($item)) {
                continue;
            }
            $pName = (string) ($item['name'] ?? '');
            $pType = (string) ($item['type'] ?? 'string');
            if (preg_match('/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/', $pName) !== 1) {
                continue;
            }
            if (isset($seen[$pName])) {
                continue;
            }
            $seen[$pName] = true;
            $clean[] = [
                'name' => $pName,
                'type' => in_array($pType, $allowedTypes, true) ? $pType : 'string',
            ];
        }

        return $clean;
    }
}