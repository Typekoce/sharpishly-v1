<?php
declare(strict_types=1);

namespace App\Models;

final class RustModel extends ToolBuilderModel
{
    protected string $ext = 'rs';
    protected string $dir = 'rust-tools';
    protected array $templates = [
        'stdio_tool' => 'STDIN/STDOUT JSON server tool',
        'http_tool'  => 'HTTP endpoint tool',
    ];

    // protected function lintCmd(string $file): ?string
    // {
    //     return 'rustc --edition 2021 -Z parse-only ' . escapeshellarg($file);
    // }

    protected function lintCmd(string $file): ?string
    {
        return 'rustc --edition 2021 --crate-type bin -o /tmp/rust_check_' . md5($file) . ' ' . escapeshellarg($file)
            . ' && rm -f /tmp/rust_check_' . md5($file);
    }

    protected function compile(string $name, string $template, string $desc, array $params): string
    {
        $fields = $this->typeMap(
            $params,
            ['number' => 'f64', 'boolean' => 'bool', 'Record<string, unknown>' => 'String'],
            'String'
        );
        $props = implode("\n    ", array_map(
            static fn(array $p): string => "pub {$p['name']}: Option<{$p['type']}>,",
            $fields
        ));

        $body = $template === 'http_tool'
            ? 'Ok(std::env::var("TOOL_ENDPOINT").unwrap_or_else(|_| "127.0.0.1:8080".into()))'
            : "Ok(format!(\"{\\\"ok\\\":true,\\\"tool\\\":\\\"{$name}\\\"}\"))";

        return <<<RS
// {$name}: {$desc}
use std::io::{self, Read};

#[derive(Debug, Default)]
pub struct Input {
    {$props}
}

pub fn run(_input: &Input) -> Result<String, String> {
    {$body}
}

fn main() {
    let mut raw = String::new();
    let _ = io::stdin().read_to_string(&mut raw);
    match run(&Input::default()) {
        Ok(out) => println!("{out}"),
        Err(err) => { eprintln!("{err}"); std::process::exit(1); }
    }
}
RS;
    }
}