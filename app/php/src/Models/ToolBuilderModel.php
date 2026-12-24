<?php
declare(strict_types=1);

namespace App\Models;

abstract class ToolBuilderModel extends BaseModel
{
    protected string $extension = 'txt';
    protected string $storageSubdir = 'tools';
    private string $outputDir;

    public function __construct(?string $outputDir = null)
    {
        parent::__construct();
        $baseDir = dirname(__DIR__, 2) . '/storage/' . trim($this->storageSubdir, '/');
        $this->outputDir = $outputDir ?? $baseDir;
    }

    public function extension(): string
    {
        return $this->extension;
    }

    /** @return array<string, string> */
    abstract public function templates(): array;

    /** @return array<string, mixed> */
    abstract public function validateSyntax(string $name): array;

    /** @param list<array{name:string,type:string}> $params */
    abstract protected function renderSource(
        string $name,
        string $template,
        string $description,
        array $params
    ): string;

    /** @return list<string> */
    public function listBuilt(): array
    {
        if (!is_dir($this->outputDir)) {
            return [];
        }

        $suffix = '.' . $this->extension;
        $files = glob($this->outputDir . '/*' . $suffix) ?: [];

        return array_map(
            static fn(string $path): string => basename($path, $suffix),
            $files
        );
    }

    /** @return array<string, mixed>|null */
    public function readTool(string $name): ?array
    {
        $path = $this->resolvePath($name);
        if ($path === null || !is_file($path)) {
            return null;
        }

        return [
            'name'   => basename($path, '.' . $this->extension),
            'path'   => $path,
            'source' => (string) file_get_contents($path),
        ];
    }

    /**
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function build(array $input): array
    {
        $name        = (string) ($input['name'] ?? '');
        $template    = (string) ($input['template'] ?? '');
        $description = trim((string) ($input['description'] ?? 'Generated server tool'));
        $params      = $this->normalizeParams($input['params'] ?? []);

        $path = $this->resolvePath($name);
        if ($path === null) {
            return ['ok' => false, 'error' => 'Name must match [a-z][a-z0-9_]{1,63}'];
        }

        $templates = $this->templates();
        if ($template === '' && $templates !== []) {
            $template = (string) array_key_first($templates);
        }
        if (!isset($templates[$template])) {
            return ['ok' => false, 'error' => 'Unknown template'];
        }

        $this->ensureDir($this->outputDir);

        $code = $this->renderSource($name, $template, $description, $params);
        if (!$this->writeAtomic($path, $code)) {
            return ['ok' => false, 'error' => 'Failed to write tool source'];
        }

        return [
            'ok'       => true,
            'name'     => $name,
            'template' => $template,
            'file'     => basename($path),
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

    protected function resolvePath(string $name): ?string
    {
        if (preg_match('/^[a-z][a-z0-9_]{1,63}$/', $name) !== 1) {
            return null;
        }

        return $this->outputDir . '/' . $name . '.' . $this->extension;
    }

    protected function ensureDir(string $dir): void
    {
        if (!is_dir($dir)) {
            mkdir($dir, 0750, true);
        }
    }

    protected function writeAtomic(string $path, string $content): bool
    {
        $tmp = $path . '.tmp.' . bin2hex(random_bytes(4));
        if (file_put_contents($tmp, $content, LOCK_EX) === false) {
            @unlink($tmp);
            return false;
        }

        if (!rename($tmp, $path)) {
            @unlink($tmp);
            return false;
        }

        return true;
    }

    /** @return array<string, mixed> */
    protected function runBinaryCheck(string $binary, string ...$commands): array
    {
        $resolved = trim((string) shell_exec('command -v ' . escapeshellarg($binary) . ' 2>/dev/null'));
        if ($resolved === '') {
            return [
                'ok'      => true,
                'checked' => 'structural_only',
                'note'    => $binary . ' not installed; skipped compiler check',
            ];
        }

        $logs = [];
        foreach ($commands as $cmd) {
            $output = [];
            $exitCode = 1;
            exec($cmd . ' 2>&1', $output, $exitCode);
            $logs[] = implode("\n", $output);

            if ($exitCode !== 0) {
                return [
                    'ok'      => false,
                    'checked' => $binary,
                    'output'  => trim(implode("\n", $logs)),
                ];
            }
        }

        return [
            'ok'      => true,
            'checked' => $binary,
            'output'  => trim(implode("\n", $logs)),
        ];
    }

    protected function toPascalCase(string $snake): string
    {
        $parts = preg_split('/[^a-zA-Z0-9]+/', strtolower($snake), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        return implode('', array_map('ucfirst', $parts));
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

        foreach ($raw as $item) {
            if (!is_array($item)) {
                continue;
            }

            $pName = (string) ($item['name'] ?? '');
            $pType = (string) ($item['type'] ?? 'string');

            if (preg_match('/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/', $pName) !== 1) {
                continue;
            }

            $clean[] = [
                'name' => $pName,
                'type' => in_array($pType, $allowedTypes, true) ? $pType : 'string',
            ];
        }

        return $clean;
    }
}