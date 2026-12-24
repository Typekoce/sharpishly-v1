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

    protected function lintCmd(string $file): ?string
    {
        return 'tsc --noEmit --strict --target ES2022 --module NodeNext ' . escapeshellarg($file);
    }

    protected function compile(string $name, string $template, string $desc, array $params): string
    {
        $fields = $this->typeMap(
            $params,
            ['number' => 'number', 'boolean' => 'boolean', 'Record<string, unknown>' => 'Record<string, unknown>'],
            'string'
        );
        $props = implode("\n  ", array_map(
            static fn(array $p): string => "{$p['name']}?: {$p['type']};",
            $fields
        ));

        $body = $template === 'http_tool'
            ? "  const url = process.env.TOOL_ENDPOINT ?? 'http://127.0.0.1:8080';\n  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });\n  return { ok: res.ok, status: res.status, data: await res.json() };"
            : "  return { ok: true, tool: '{$name}', input };";

        return <<<TS
// {$name}: {$desc}
export interface Input {
  {$props}
}

export async function run(input: Input): Promise<unknown> {
{$body}
}
TS;
    }
}