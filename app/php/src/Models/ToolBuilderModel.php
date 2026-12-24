<?php
declare(strict_types=1);

namespace App\Models;

use App\Exceptions\ToolNotFoundException;
use App\Exceptions\ToolValidationException;

abstract class ToolBuilderModel extends BaseModel
{
    protected string $ext = 'txt';
    protected string $dir = 'tools';
    protected array $templates = [];

    abstract protected function compile(string $name, string $template, string $desc, array $params): string;
    abstract protected function lintCmd(string $file): ?string;

    public function catalog(): array
    {
        $files = glob($this->storage($this->dir) . '/*.' . $this->ext) ?: [];
        return [
            'extension' => $this->ext,
            'templates' => $this->templates,
            'tools'     => array_map(fn(string $f): string => basename($f, '.' . $this->ext), $files),
        ];
    }

    public function build(array $data): array
    {
        $name     = $this->validName((string) ($data['name'] ?? ''));
        $template = (string) ($data['template'] ?? (array_key_first($this->templates) ?? ''));
        if (!isset($this->templates[$template])) {
            throw new ToolValidationException('Unknown template');
        }

        $desc   = $this->cleanComment((string) ($data['description'] ?? 'Generated server tool'));
        $params = is_array($data['params'] ?? null) ? $data['params'] : [];
        $file   = $this->filePath($name);

        $this->writeFile($file, $this->compile($name, $template, $desc, $params));

        return ['ok' => true, 'name' => $name, 'template' => $template, 'file' => basename($file)];
    }

    /** @return array{name:string,source:string} */
    public function fetch(string $name): array
    {
        $file = $this->filePath($this->validName($name));
        if (!is_file($file)) {
            throw new ToolNotFoundException('Tool not found');
        }
        return ['name' => $name, 'source' => (string) file_get_contents($file)];
    }

    // public function lint(string $name): array
    // {
    //     $file = $this->filePath($this->validName($name));
    //     if (!is_file($file)) {
    //         throw new ToolNotFoundException('Tool not found');
    //     }

    //     $cmd = $this->lintCmd($file);
    //     if ($cmd === null) {
    //         return ['ok' => true, 'skipped' => true];
    //     }

    //     exec($cmd . ' 2>&1', $out, $code);
    //     return ['ok' => $code === 0, 'output' => implode("\n", $out)];
    // }

    public function lint(string $name): array
    {
        $file = $this->filePath($this->validName($name));
        if (!is_file($file)) {
            throw new ToolNotFoundException('Tool not found');
        }

        $cmd = $this->lintCmd($file);
        if ($cmd === null) {
            return ['ok' => true, 'skipped' => true];
        }

        $bin = strtok(trim($cmd), ' ') ?: '';
        if ($bin !== '' && trim((string) shell_exec('command -v ' . escapeshellarg($bin) . ' 2>/dev/null')) === '') {
            return ['ok' => true, 'skipped' => true, 'note' => "{$bin} not installed"];
        }

        exec($cmd . ' 2>&1', $out, $code);
        return ['ok' => $code === 0, 'output' => implode("\n", $out)];
    }

    public function remove(string $name): array
    {
        $file = $this->filePath($this->validName($name));
        if (!is_file($file) || !unlink($file)) {
            throw new ToolNotFoundException('Tool not found');
        }
        return ['ok' => true, 'deleted' => $name];
    }

    protected function validName(string $name): string
    {
        if (preg_match('/^[a-z][a-z0-9_]{1,63}$/', $name) !== 1) {
            throw new ToolValidationException('Name must match [a-z][a-z0-9_]{1,63}');
        }
        return $name;
    }

    protected function cleanComment(string $text): string
    {
        $singleLine = preg_replace('/[\r\n\x00-\x1f]+/', ' ', $text) ?? '';
        return addslashes(trim($singleLine));
    }

    protected function filePath(string $name): string
    {
        return $this->storage($this->dir) . '/' . $name . '.' . $this->ext;
    }

    protected function writeFile(string $file, string $content): void
    {
        $dir = dirname($file);
        if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
            throw new ToolValidationException('Failed to create tool directory');
        }

        $tmp = $file . '.tmp.' . bin2hex(random_bytes(4));
        if (file_put_contents($tmp, $content, LOCK_EX) === false || !rename($tmp, $file)) {
            @unlink($tmp);
            throw new ToolValidationException('Failed to write tool source');
        }
    }

    /** @return list<array{name:string,type:string}> */
    protected function typeMap(array $params, array $map, string $default): array
    {
        $out = [];
        foreach ($params as $p) {
            $pName = (string) ($p['name'] ?? '');
            if (!is_array($p) || preg_match('/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/', $pName) !== 1) {
                continue;
            }
            $out[] = ['name' => $pName, 'type' => $map[$p['type'] ?? ''] ?? $default];
        }
        return $out;
    }
}