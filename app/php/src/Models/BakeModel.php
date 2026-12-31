<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;
use Throwable;

/** Generates a module: database table, PHP, JavaScript, HTML, CSS and wiring. */
final class BakeModel extends CrudModel
{
    protected const TABLE = 'bakes';
    private const COLUMNS = [
        'text' => 'VARCHAR(255)', 'textarea' => 'TEXT', 'number' => 'DOUBLE',
        'email' => 'VARCHAR(255)', 'date' => 'DATE', 'checkbox' => 'TINYINT(1)',
    ];
    private const RESERVED = ['api', 'app', 'php', 'base', 'router', 'admin', 'crud', 'bake', 'auth', 'flash', 'spinner', 'global', 'render', 'home'];

    public function history(): array
    {
        $this->createBakeTable();
        return $this->all();
    }

    public function bake(array $input, int $userId): array
    {
        if (!(defined('BAKE_ENABLED') ? BAKE_ENABLED : getenv('BAKE_ENABLED'))) {
            throw new RuntimeException('Baking is disabled. Set BAKE_ENABLED in env.php.');
        }
        [$slug, $title, $tag, $fields] = $this->validate($input);
        $name = ucfirst($slug);
        $src = 'app/php/src';

        // Plan and check every change before touching anything.
        $files = [
            "{$src}/Controllers/{$name}Controller.php" => 'controller.php',
            "{$src}/Models/{$name}Model.php" => 'model.php',
            "build/javascript/controllers/{$slug}_controller.js" => 'controller.js',
            "public/views/pages/{$slug}.html" => 'view.html',
            "build/css/{$slug}.css" => 'style.css',
        ];
        foreach (array_keys($files) as $path) {
            $dir = dirname(PROJECT_ROOT . "/{$path}");
            foreach (glob("{$dir}/*") ?: [] as $existing) {
                if (strcasecmp(basename($existing), basename($path)) === 0) {
                    throw new RuntimeException("A module called {$slug} already exists");
                }
            }
            if (!is_writable($dir)) {
                throw new RuntimeException('Not writable: ' . dirname($path));
            }
        }

        $js = JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR;
        $values = [
            '__NAME__' => $name,
            '__SLUG__' => $slug,
            '__TITLE__' => htmlspecialchars($title, ENT_QUOTES),
            '__FIELDS_PHP__' => implode("\n", array_map(
                fn(array $f) => "        '{$f['name']}' => ['{$f['type']}', " . ($f['required'] ? 'true' : 'false') . '],',
                $fields
            )),
            '__FIELDS_JS__' => json_encode($fields, $js | JSON_PRETTY_PRINT),
        ];

        $card = "\n            { datapage: '{$slug}', tag: " . json_encode($tag, $js)
            . ', title: ' . json_encode($title, $js) . ", route: '{$slug}' },";
        $edits = [];
        // Before the closing bracket, so module styles load after global.css.
        $this->insert($edits, 'build.sh', '/^CSS_FILES=\(.*?(?=^\))/ms', "    build/css/{$slug}.css\n");
        $this->insert($edits, 'build.sh', '/(?=^[ \t]*build\/javascript\/core\/global\.js)/m', "    build/javascript/controllers/{$slug}_controller.js\n");
        $this->insert($edits, 'build/javascript/core/app_routes.js', '/const pages = \{\n/', "        {$slug}: () => {$name}Controller.index(),\n");
        $this->insert($edits, 'build/javascript/controllers/modules_controller.js', '/links\(\)\s*\{\s*return\s*\[/', $card);

        $table = "mod_{$slug}";
        $columns = ['id' => 'INT AUTO_INCREMENT PRIMARY KEY'];
        foreach ($fields as $f) {
            $columns[$f['name']] = self::COLUMNS[$f['type']] . ' NULL';
        }
        $columns['created_at'] = 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP';

        // Record the table in ScaffoldModel, so syncSchema() creates it on other machines.
        $definition = "            '{$table}' => [\n" . implode('', array_map(
            fn(string $column, string $spec) => "                '{$column}' => '{$spec}',\n",
            array_keys($columns),
            $columns
        )) . "            ],\n\n";
        $this->insert($edits, "{$src}/Models/ScaffoldModel.php", '/function getTableDefinitions\(\): array\s*\{\s*return \[\r?\n/', $definition);

        $this->createBakeTable();
        // The mod_ prefix keeps baked modules away from tables such as auth or users.
        if (!$this->db->createTable($table, $columns)) {
            throw new RuntimeException('Could not create the table');
        }

        $originals = [];
        $created = [];
        try {
            foreach ($files as $path => $template) {
                $code = strtr((string) file_get_contents(dirname(__DIR__) . "/templates/bake/{$template}.tpl"), $values);
                $this->write(PROJECT_ROOT . "/{$path}", $code);
                $created[] = $path;
            }
            foreach ($edits as $path => $content) {
                $originals[$path] = file_get_contents(PROJECT_ROOT . "/{$path}");
                $this->write(PROJECT_ROOT . "/{$path}", $content);
            }
            $saved = $this->update(self::TABLE, [
                'slug' => $slug, 'title' => $title, 'tag' => $tag, 'created_by' => $userId,
                'fields' => json_encode($fields), 'files' => json_encode($created),
            ]);
            if (is_array($saved) || $saved === false) {
                throw new RuntimeException('Could not log the bake');
            }
        } catch (Throwable $e) {
            foreach ($created as $path) {
                @unlink(PROJECT_ROOT . "/{$path}");
            }
            foreach ($originals as $path => $content) {
                try {
                    $this->write(PROJECT_ROOT . "/{$path}", $content);
                } catch (Throwable) {
                    // Keep restoring the other files.
                }
            }
            throw new RuntimeException('Bake failed and was undone: ' . $e->getMessage());
        }

        return ['slug' => $slug, 'files' => $created, 'next' => 'Open Modules to use it. Run ./build.sh to make it permanent.'];
    }

    private function validate(array $input): array
    {
        $slug = is_string($input['slug'] ?? null) ? $input['slug'] : '';
        if (!preg_match('/^[a-z][a-z0-9]{2,30}$/D', $slug) || in_array($slug, self::RESERVED, true)) {
            throw new RuntimeException('Module name: 3-31 lowercase letters or numbers, not a reserved word');
        }
        $clean = fn(mixed $v): string => trim((string) preg_replace('/[\p{C}\p{Zl}\p{Zp}]+/u', ' ', is_string($v) ? $v : ''));
        $title = $clean($input['title'] ?? '');
        $tag = $clean($input['tag'] ?? '');
        if ($title === '' || $tag === '' || strlen($title) > 60 || strlen($tag) > 30) {
            throw new RuntimeException('Enter a title and a tag');
        }

        $fields = [];
        foreach (is_array($input['fields'] ?? null) ? $input['fields'] : [] as $f) {
            $name = is_string($f['name'] ?? null) ? $f['name'] : '';
            $type = is_string($f['type'] ?? null) ? $f['type'] : '';
            $label = $clean($f['label'] ?? '') ?: ucfirst($name);
            if (!preg_match('/^[a-z][a-z0-9_]{0,30}$/D', $name) || in_array($name, ['id', 'created_at'], true)
                || !isset(self::COLUMNS[$type]) || isset($fields[$name]) || strlen($label) > 60) {
                throw new RuntimeException("Invalid or duplicate field: {$name}");
            }
            $fields[$name] = ['name' => $name, 'label' => $label, 'type' => $type, 'required' => !empty($f['required'])];
        }
        if ($fields === [] || count($fields) > 20) {
            throw new RuntimeException('Add between 1 and 20 fields');
        }
        return [$slug, $title, $tag, array_values($fields)];
    }

    /** Adds $text after the match of $pattern in the planned version of $path. */
    private function insert(array &$edits, string $path, string $pattern, string $text): void
    {
        $file = PROJECT_ROOT . "/{$path}";
        // A locked file can still be replaced if its folder is writable (see write()).
        if (!is_writable($file) && !is_writable(dirname($file))) {
            throw new RuntimeException("Not writable: {$path}");
        }
        $content = $edits[$path] ?? (string) file_get_contents($file);
        if (!preg_match($pattern, $content, $match, PREG_OFFSET_CAPTURE)) {
            throw new RuntimeException("Cannot find where to add the module in {$path}");
        }
        $edits[$path] = substr_replace($content, $text, $match[0][1] + strlen($match[0][0]), 0);
    }

    private function write(string $path, string $content): void
    {
        if (!file_exists($path) || is_writable($path)) {
            if (file_put_contents($path, $content, LOCK_EX) === false) {
                throw new RuntimeException('Could not write ' . basename($path));
            }
            return;
        }

        // Locked file: write a copy beside it, then rename the copy over the original.
        $dir = dirname($path);
        $temp = is_writable($dir) ? tempnam($dir, '.bake') : false;
        if ($temp === false) {
            throw new RuntimeException('Could not replace ' . basename($path));
        }
        // Keep the old mode (including execute on build.sh) and let the group write.
        $ok = file_put_contents($temp, $content) !== false
            && chmod($temp, (fileperms($path) & 0777) | 0660);
        @chgrp($temp, (int) filegroup($path));
        if (!$ok || !rename($temp, $path)) {
            @unlink($temp);
            throw new RuntimeException('Could not replace ' . basename($path));
        }
    }

    private function createBakeTable(): void
    {
        $this->db->createTable(self::TABLE, [
            'id' => 'INT AUTO_INCREMENT PRIMARY KEY',
            'slug' => 'VARCHAR(31) NOT NULL UNIQUE',
            'title' => 'VARCHAR(255) NOT NULL',
            'tag' => 'VARCHAR(255) NOT NULL',
            'fields' => 'LONGTEXT NOT NULL',
            'files' => 'LONGTEXT NOT NULL',
            'created_by' => 'INT NOT NULL',
            'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
        ]);
    }
}