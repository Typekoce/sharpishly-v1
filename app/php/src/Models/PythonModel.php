<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/**
 * Zero-dependency scaffolder that generates Python source folders,
 * Boomi-equivalent stdlib module files, frontend assets, and a unittest test.
 */
final class PythonModel
{
    /**
     * @return array{targetDir: string, created: list<string>}
     */
    public function generateModule(string $module, string $namespace, string $targetDir): array
    {
        $slug = strtolower(str_replace('-', '_', $module));
        $classPrefix = ucfirst($slug);

        $dirs = [
            "{$targetDir}/src/controllers",
            "{$targetDir}/src/models",
            "{$targetDir}/tests",
            "{$targetDir}/resources/views",
            "{$targetDir}/resources/css",
            "{$targetDir}/resources/js",
        ];

        foreach ($dirs as $dir) {
            if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
                throw new RuntimeException("Failed to create directory: {$dir}");
            }
        }

        $files = [
            "{$targetDir}/src/models/{$slug}_model.py"
                => $this->modelTemplate($classPrefix, $slug, $namespace),
            "{$targetDir}/src/controllers/{$slug}_controller.py"
                => $this->controllerTemplate($classPrefix, $slug),
            "{$targetDir}/tests/test_{$slug}_module.py"
                => $this->testTemplate($classPrefix, $slug),
            "{$targetDir}/resources/views/{$slug}.html"
                => $this->htmlTemplate($slug, $classPrefix),
            "{$targetDir}/resources/css/{$slug}.css"
                => $this->cssTemplate($slug),
            "{$targetDir}/resources/js/{$slug}_controller.js"
                => $this->jsTemplate($slug, $classPrefix),
        ];

        $created = [];
        foreach ($files as $path => $content) {
            if (file_put_contents($path, $content) === false) {
                throw new RuntimeException("Failed to write file: {$path}");
            }
            $created[] = $path;
        }

        return [
            'targetDir' => $targetDir,
            'created' => $created,
        ];
    }

    private function modelTemplate(string $classPrefix, string $slug, string $namespace): string
    {
        $envUpper = strtoupper($slug);
        return <<<PY
"""{$classPrefix} Platform API client using Python stdlib only."""

from __future__ import annotations

import base64
import json
import os
from urllib.parse import quote
from urllib.request import Request, urlopen


class {$classPrefix}Model:
    BASE = "https://api.boomi.com/api/rest/v1"
    NAMESPACE = "{$namespace}"

    def list_objects(self, object_type: str) -> list[dict[str, str]]:
        data = self._post(f"{object_type}/query", {"QueryFilter": {}})
        rows = data.get("result") or []
        return [
            {"id": str(row.get("id", "")), "name": str(row.get("name", ""))}
            for row in rows
            if isinstance(row, dict)
        ]

    def execute(self, process_id: str, atom_id: str) -> dict:
        return self._post(
            "ExecutionRequest",
            {
                "@type": "ExecutionRequest",
                "processId": process_id,
                "atomId": atom_id,
            },
        )

    def _post(self, path: str, payload: dict) -> dict:
        account = os.environ.get("{$envUpper}_ACCOUNT_ID", "").strip()
        user = os.environ.get("{$envUpper}_USERNAME", "").strip()
        token = os.environ.get("{$envUpper}_API_TOKEN", "").strip()
        if not account or not user or not token:
            raise RuntimeError("{$classPrefix} credentials are not configured")

        raw_auth = f"BOOMI_TOKEN.{user}:{token}".encode("utf-8")
        auth_header = "Basic " + base64.b64encode(raw_auth).decode("ascii")
        url = f"{self.BASE}/{quote(account, safe='')}/{path}"

        req = Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "Authorization": auth_header,
            },
            method="POST",
        )
        with urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8"))
PY . "\n";
    }

    private function controllerTemplate(string $classPrefix, string $slug): string
    {
        return <<<PY
"""Thin controller for {$classPrefix} operations."""

from __future__ import annotations

from src.models.{$slug}_model import {$classPrefix}Model


class {$classPrefix}Controller:
    def __init__(self, model: {$classPrefix}Model | None = None) -> None:
        self.model = model or {$classPrefix}Model()

    def processes(self) -> dict:
        return {"ok": True, "data": self.model.list_objects("Process")}

    def atoms(self) -> dict:
        return {"ok": True, "data": self.model.list_objects("Atom")}

    def execute(self, process_id: str, atom_id: str) -> dict:
        if not process_id.strip() or not atom_id.strip():
            return {"ok": False, "error": "processId and atomId are required"}
        return {"ok": True, "data": self.model.execute(process_id.strip(), atom_id.strip())}
PY . "\n";
    }

    private function testTemplate(string $classPrefix, string $slug): string
    {
        return <<<PY
import unittest
from unittest.mock import patch

from src.controllers.{$slug}_controller import {$classPrefix}Controller
from src.models.{$slug}_model import {$classPrefix}Model


class Test{$classPrefix}Module(unittest.TestCase):
    def test_execute_requires_ids(self) -> None:
        ctrl = {$classPrefix}Controller({$classPrefix}Model())
        res = ctrl.execute("", "atom-1")
        self.assertFalse(res["ok"])

    @patch.dict("os.environ", {}, clear=True)
    def test_missing_credentials_raises(self) -> None:
        ctrl = {$classPrefix}Controller({$classPrefix}Model())
        with self.assertRaises(RuntimeError):
            ctrl.processes()


if __name__ == "__main__":
    unittest.main()
PY . "\n";
    }

    private function htmlTemplate(string $slug, string $classPrefix): string
    {
        return <<<HTML
<section id="{$slug}">
    <header>
        <h2>{$classPrefix}</h2>
        <p>Start an integration process on a runtime. This runs against your real {$classPrefix} account.</p>
    </header>
    <form id="{$slug}-form">
        <label>Process <select id="{$slug}-process"></select></label>
        <label>Runtime <select id="{$slug}-atom"></select></label>
        <button type="submit" id="{$slug}-run">Run process</button>
    </form>
    <p id="{$slug}-status" role="status"></p>
    <pre id="{$slug}-output" tabindex="0">No execution requested yet.</pre>
</section>
HTML . "\n";
    }

    private function cssTemplate(string $slug): string
    {
        return <<<CSS
#{$slug} { max-width: 40rem; margin: 0 auto; padding: 1rem; }
#{$slug} form, #{$slug} label { display: flex; flex-direction: column; gap: .4rem; }
#{$slug} select, #{$slug} button { font: inherit; color: inherit; background: transparent; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); border-radius: 3px; padding: .45rem .7rem; }
#{$slug} option { color: initial; }
#{$slug} button { cursor: pointer; }
#{$slug} button:disabled { opacity: .5; cursor: wait; }
#{$slug} :focus-visible { outline: 2px solid var(--accent-cyan, #0891b2); outline-offset: 2px; }
#{$slug} pre { overflow: auto; padding: .8rem; border-left: 3px solid var(--accent-cyan, #0891b2); }
#{$slug} .is-error { color: #dc2626; }
CSS . "\n";
    }

    private function jsTemplate(string $slug, string $classPrefix): string
    {
        return <<<JS
const {$classPrefix}Controller = {
    armed: false,

    index() {
        const root = app.el('{$slug}');
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        app.el('{$slug}-form').addEventListener('change', () => this.disarm());
        app.el('{$slug}-form').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.execute();
        });

        void this.load('processes', '{$slug}-process');
        void this.load('atoms', '{$slug}-atom');
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`{$slug}/\${action}`), body ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            } : undefined);
            return await res.json();
        } catch (error) {
            return { ok: false, error: error.message };
        }
    },

    async load(action, selectId) {
        const res = await this.call(action);
        if (!res.ok) return this.setStatus(`Could not load \${action}. \${res.error}`, true);

        app.el(selectId).replaceChildren(...res.data.map(({ id, name }) => {
            const option = app.item('option', '', name || id);
            option.value = id;
            return option;
        }));
    },

    async execute() {
        const processId = app.el('{$slug}-process').value;
        const atomId = app.el('{$slug}-atom').value;
        if (!processId || !atomId) return this.setStatus('Choose a process and a runtime.', true);

        const button = app.el('{$slug}-run');
        if (!this.armed) {
            this.armed = true;
            button.textContent = 'Confirm run';
            return;
        }
        this.disarm();
        button.disabled = true;
        this.setStatus('Requesting execution…');
        const res = await this.call('execute', { processId, atomId });
        button.disabled = false;

        this.setStatus(res.ok ? 'Execution requested.' : res.error, !res.ok);
        app.el('{$slug}-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        app.el('{$slug}-run').textContent = 'Run process';
    },

    setStatus(text, isError = false) {
        const status = app.el('{$slug}-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};
JS . "\n";
    }
}
