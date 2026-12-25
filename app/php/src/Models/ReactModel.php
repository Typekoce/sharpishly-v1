<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/**
 * Zero-dependency scaffolder that generates React JS source folders,
 * Boomi-equivalent model/controller/component files, assets, and a test.
 */
final class ReactModel
{
    /**
     * @return array{targetDir: string, created: list<string>}
     */
    public function generateModule(string $module, string $namespace, string $targetDir): array
    {
        $slug = strtolower($module);
        $classPrefix = ucfirst($slug);

        $dirs = [
            "{$targetDir}/src/controllers",
            "{$targetDir}/src/models",
            "{$targetDir}/src/components",
            "{$targetDir}/tests",
            "{$targetDir}/public",
        ];

        foreach ($dirs as $dir) {
            if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
                throw new RuntimeException("Failed to create directory: {$dir}");
            }
        }

        $files = [
            "{$targetDir}/src/models/{$classPrefix}Model.js"
                => $this->modelTemplate($classPrefix, $slug),
            "{$targetDir}/src/controllers/{$classPrefix}Controller.js"
                => $this->controllerTemplate($classPrefix, $slug),
            "{$targetDir}/src/components/{$classPrefix}Panel.js"
                => $this->componentTemplate($classPrefix, $slug),
            "{$targetDir}/tests/{$slug}_module_test.mjs"
                => $this->testTemplate($classPrefix, $slug),
            "{$targetDir}/public/{$slug}.html"
                => $this->htmlTemplate($slug, $classPrefix, $namespace),
            "{$targetDir}/public/{$slug}.css"
                => $this->cssTemplate($slug),
            "{$targetDir}/public/{$slug}_controller.js"
                => $this->bridgeJsTemplate($slug, $classPrefix),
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

    private function modelTemplate(string $classPrefix, string $slug): string
    {
        return <<<JS
/** {$classPrefix} API client wrapper for browser/ESM callers. */
export class {$classPrefix}Model {
    constructor(baseUrl = '/{$slug}', fetcher = fetch.bind(globalThis)) {
        this.baseUrl = baseUrl.replace(/\/+$/, '');
        this.fetcher = fetcher;
    }

    list(objectType) {
        if (objectType === 'Process') return this.call('processes');
        if (objectType === 'Atom') return this.call('atoms');
        throw new Error(`Unsupported object type: \${objectType}`);
    }

    execute(processId, atomId) {
        if (!processId || !atomId) {
            throw new Error('processId and atomId are required');
        }
        return this.call('execute', { processId, atomId });
    }

    async call(action, body) {
        const res = await this.fetcher(`\${this.baseUrl}/\${action}`, body ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        } : undefined);
        return res.json();
    }
}
JS . "\n";
    }

    private function controllerTemplate(string $classPrefix, string $slug): string
    {
        return <<<JS
import { {$classPrefix}Model } from '../models/{$classPrefix}Model.js';

export class {$classPrefix}Controller {
    constructor(model = new {$classPrefix}Model('/{$slug}')) {
        this.model = model;
        this.armed = false;
    }

    async loadProcesses() {
        return this.model.list('Process');
    }

    async loadAtoms() {
        return this.model.list('Atom');
    }

    disarm() {
        this.armed = false;
        return 'Run process';
    }

    async execute(processId, atomId) {
        if (!processId || !atomId) {
            return { ok: false, error: 'Choose a process and a runtime.' };
        }
        if (!this.armed) {
            this.armed = true;
            return { ok: false, armed: true, label: 'Confirm run' };
        }
        this.armed = false;
        return this.model.execute(processId, atomId);
    }
}
JS . "\n";
    }

    private function componentTemplate(string $classPrefix, string $slug): string
    {
        return <<<JS
/** Zero-build React.createElement component mirroring {$slug}.html. */
export function {$classPrefix}Panel({ React, controller }) {
    const h = React.createElement;
    const [processes, setProcesses] = React.useState([]);
    const [atoms, setAtoms] = React.useState([]);
    const [processId, setProcessId] = React.useState('');
    const [atomId, setAtomId] = React.useState('');
    const [armed, setArmed] = React.useState(false);
    const [busy, setBusy] = React.useState(false);
    const [status, setStatus] = React.useState('');
    const [isError, setIsError] = React.useState(false);
    const [output, setOutput] = React.useState('No execution requested yet.');

    React.useEffect(() => {
        let active = true;
        Promise.all([controller.loadProcesses(), controller.loadAtoms()])
            .then(([procRes, atomRes]) => {
                if (!active) return;
                if (procRes?.ok && Array.isArray(procRes.data)) {
                    setProcesses(procRes.data);
                    if (procRes.data[0]) setProcessId(procRes.data[0].id);
                } else {
                    setStatus(`Could not load processes. \${procRes?.error ?? ''}`);
                    setIsError(true);
                }
                if (atomRes?.ok && Array.isArray(atomRes.data)) {
                    setAtoms(atomRes.data);
                    if (atomRes.data[0]) setAtomId(atomRes.data[0].id);
                } else {
                    setStatus(`Could not load atoms. \${atomRes?.error ?? ''}`);
                    setIsError(true);
                }
            })
            .catch((err) => {
                if (!active) return;
                setStatus(err.message);
                setIsError(true);
            });
        return () => { active = false; };
    }, [controller]);

    function disarm() {
        controller.disarm();
        setArmed(false);
    }

    async function onSubmit(e) {
        e.preventDefault();
        if (!processId || !atomId) {
            setStatus('Choose a process and a runtime.');
            setIsError(true);
            return;
        }
        if (!armed) {
            controller.armed = false;
            await controller.execute(processId, atomId);
            setArmed(true);
            return;
        }
        disarm();
        setBusy(true);
        setIsError(false);
        setStatus('Requesting execution…');
        controller.armed = true;
        const res = await controller.execute(processId, atomId);
        setBusy(false);
        setStatus(res.ok ? 'Execution requested.' : (res.error || 'Execution failed.'));
        setIsError(!res.ok);
        setOutput(JSON.stringify(res, null, 2));
    }

    return h('section', { id: '{$slug}' },
        h('header', null,
            h('h2', null, '{$classPrefix}'),
            h('p', null, 'Start an integration process on a runtime. This runs against your real {$classPrefix} account.')
        ),
        h('form', { id: '{$slug}-form', onSubmit },
            h('label', null, 'Process ',
                h('select', {
                    id: '{$slug}-process',
                    value: processId,
                    onChange: (e) => { setProcessId(e.target.value); disarm(); }
                }, processes.map((item) => h('option', { key: item.id, value: item.id }, item.name || item.id)))
            ),
            h('label', null, 'Runtime ',
                h('select', {
                    id: '{$slug}-atom',
                    value: atomId,
                    onChange: (e) => { setAtomId(e.target.value); disarm(); }
                }, atoms.map((item) => h('option', { key: item.id, value: item.id }, item.name || item.id)))
            ),
            h('button', { type: 'submit', id: '{$slug}-run', disabled: busy }, armed ? 'Confirm run' : 'Run process')
        ),
        h('p', { id: '{$slug}-status', role: 'status', className: isError ? 'is-error' : '' }, status),
        h('pre', { id: '{$slug}-output', tabIndex: 0 }, output)
    );
}
JS . "\n";
    }

    private function testTemplate(string $classPrefix, string $slug): string
    {
        return <<<JS
import assert from 'node:assert/strict';
import { {$classPrefix}Controller } from '../src/controllers/{$classPrefix}Controller.js';
import { {$classPrefix}Model } from '../src/models/{$classPrefix}Model.js';

const calls = [];
const mockFetch = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/processes')) {
        return { json: async () => ({ ok: true, data: [{ id: 'p1', name: 'Proc 1' }] }) };
    }
    if (url.endsWith('/atoms')) {
        return { json: async () => ({ ok: true, data: [{ id: 'a1', name: 'Atom 1' }] }) };
    }
    return { json: async () => ({ ok: true, data: { executionId: 'exec-1' } }) };
};

const model = new {$classPrefix}Model('/{$slug}', mockFetch);
const controller = new {$classPrefix}Controller(model);

const procs = await controller.loadProcesses();
assert.equal(procs.ok, true);

const firstClick = await controller.execute('p1', 'a1');
assert.equal(firstClick.armed, true);
assert.equal(calls.length, 1);

const secondClick = await controller.execute('p1', 'a1');
assert.equal(secondClick.ok, true);
assert.equal(calls.length, 3);

console.log('{$slug}_module_test.mjs passed.');
JS . "\n";
    }

    private function htmlTemplate(string $slug, string $classPrefix, string $namespace): string
    {
        return <<<HTML
<section id="{$slug}" data-namespace="{$namespace}">
    <header>
        <h2>{$classPrefix} (React)</h2>
        <p>Start an integration process on a runtime. This runs against your real {$classPrefix} account.</p>
    </header>
    <div id="{$slug}-react-root"></div>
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

    private function bridgeJsTemplate(string $slug, string $classPrefix): string
    {
        return <<<JS
import { {$classPrefix}Controller } from '../src/controllers/{$classPrefix}Controller.js';
import { {$classPrefix}Model } from '../src/models/{$classPrefix}Model.js';
import { {$classPrefix}Panel } from '../src/components/{$classPrefix}Panel.js';

const {$classPrefix}Bridge = {
    mounted: false,
    mount(React, ReactDOM) {
        const mountNode = app.el('{$slug}-react-root');
        if (!mountNode || this.mounted) return;
        this.mounted = true;
        const controller = new {$classPrefix}Controller(new {$classPrefix}Model(app.url('{$slug}')));
        const root = ReactDOM.createRoot(mountNode);
        root.render(React.createElement({$classPrefix}Panel, { React, controller }));
    }
};

export default {$classPrefix}Bridge;
JS . "\n";
    }
}
