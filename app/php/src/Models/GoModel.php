<?php
declare(strict_types=1);

namespace App\Models;

final class GoModel extends ToolBuilderModel
{
    protected string $ext = 'go';
    protected string $dir = 'go-tools';
    protected array $templates = [
        'stdio_tool' => 'STDIN/STDOUT JSON server tool',
        'http_tool'  => 'HTTP POST client tool',
    ];

    protected function lintCmd(string $file): ?string
    {
        return 'gofmt -e ' . escapeshellarg($file);
    }

    protected function compile(string $name, string $template, string $desc, array $params): string
    {
        $fields = $this->typeMap($params, ['number' => 'float64', 'boolean' => 'bool'], 'string');
        $struct = implode("\n\t", array_map(
            static fn(array $p): string => ucfirst($p['name']) . ' ' . $p['type'] . ' `json:"' . $p['name'] . ',omitempty"`',
            $fields
        ));

        $body = $template === 'http_tool'
            ? "bytes, _ := json.Marshal(input)\n\tresp, err := http.Post(os.Getenv(\"TOOL_ENDPOINT\"), \"application/json\", bytes.NewReader(bytes))\n\tif err != nil { return nil, err }\n\tdefer resp.Body.Close()\n\treturn map[string]any{\"ok\": resp.StatusCode < 300, \"status\": resp.StatusCode}, nil"
            : "return map[string]any{\"ok\": true, \"tool\": \"{$name}\", \"input\": input}, nil";

        $imports = $template === 'http_tool'
            ? "\"bytes\"\n\t\"encoding/json\"\n\t\"fmt\"\n\t\"net/http\"\n\t\"os\""
            : "\"encoding/json\"\n\t\"fmt\"\n\t\"os\"";

        return <<<GO
// {$name}: {$desc}
package main

import (
\t{$imports}
)

type Input struct {
\t{$struct}
}

func run(input Input) (any, error) {
\t{$body}
}

func main() {
\tvar input Input
\t_ = json.NewDecoder(os.Stdin).Decode(&input)
\tout, err := run(input)
\tif err != nil {
\t\tfmt.Fprintln(os.Stderr, err)
\t\tos.Exit(1)
\t}
\t_ = json.NewEncoder(os.Stdout).Encode(out)
}
GO;
    }
}
