<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/**
 * Zero-dependency scaffolder that generates Kotlin source folders,
 * Boomi-equivalent classes, frontend assets, and a standalone test.
 */
final class KotlinModel
{
    /**
     * @return array{targetDir: string, created: list<string>}
     */
    public function generateModule(string $module, string $package, string $targetDir): array
    {
        $slug = strtolower($module);
        $classPrefix = ucfirst($slug);
        $pkgPath = str_replace('.', '/', $package);

        $dirs = [
            "{$targetDir}/src/main/kotlin/{$pkgPath}/controllers",
            "{$targetDir}/src/main/kotlin/{$pkgPath}/models",
            "{$targetDir}/src/test/kotlin/{$pkgPath}",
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
            "{$targetDir}/src/main/kotlin/{$pkgPath}/controllers/{$classPrefix}Controller.kt"
                => $this->controllerTemplate($package, $classPrefix),
            "{$targetDir}/src/main/kotlin/{$pkgPath}/models/{$classPrefix}Model.kt"
                => $this->modelTemplate($package, $classPrefix, $slug),
            "{$targetDir}/src/test/kotlin/{$pkgPath}/{$classPrefix}ModuleTest.kt"
                => $this->testTemplate($package, $classPrefix),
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

    private function controllerTemplate(string $package, string $classPrefix): string
    {
        return <<<KOTLIN
package {$package}.controllers

import {$package}.models.{$classPrefix}Model

class {$classPrefix}Controller(private val model: {$classPrefix}Model = {$classPrefix}Model()) {
    fun processes(): String = model.list("Process")

    fun atoms(): String = model.list("Atom")

    fun execute(processId: String, atomId: String): String {
        require(processId.isNotBlank() && atomId.isNotBlank()) {
            "processId and atomId are required"
        }
        return model.execute(processId, atomId)
    }
}
KOTLIN . "\n";
    }

    private function modelTemplate(string $package, string $classPrefix, string $slug): string
    {
        $envUpper = strtoupper($slug);
        return <<<KOTLIN
package {$package}.models

import java.net.URI
import java.net.URLEncoder
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.nio.charset.StandardCharsets
import java.time.Duration
import java.util.Base64

/** {$classPrefix} Platform API client. Credentials stay on the server. */
class {$classPrefix}Model(
    private val client: HttpClient = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(30))
        .build()
) {
    companion object {
        private const val BASE = "https://api.boomi.com/api/rest/v1"
    }

    fun list(objectType: String): String =
        post("\$objectType/query", """{"QueryFilter":{}}""")

    fun execute(processId: String, atomId: String): String {
        val body = """{"@type":"ExecutionRequest","processId":"${'$'}{escape(processId)}","atomId":"${'$'}{escape(atomId)}"}"""
        return post("ExecutionRequest", body)
    }

    private fun post(path: String, jsonBody: String): String {
        val account = env("{$envUpper}_ACCOUNT_ID")
        val user = env("{$envUpper}_USERNAME")
        val token = env("{$envUpper}_API_TOKEN")
        check(account.isNotEmpty() && user.isNotEmpty() && token.isNotEmpty()) {
            "{$classPrefix} credentials are not configured"
        }

        val encodedAccount = URLEncoder.encode(account, StandardCharsets.UTF_8)
        val uri = URI.create("\$BASE/\$encodedAccount/\$path")
        val rawAuth = "BOOMI_TOKEN.\$user:\$token".toByteArray(StandardCharsets.UTF_8)
        val auth = Base64.getEncoder().encodeToString(rawAuth)

        val request = HttpRequest.newBuilder(uri)
            .timeout(Duration.ofSeconds(30))
            .header("Content-Type", "application/json")
            .header("Accept", "application/json")
            .header("Authorization", "Basic \$auth")
            .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
            .build()

        val response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8))
        if (response.statusCode() !in 200..299) {
            throw RuntimeException("{$classPrefix} request failed (HTTP ${'$'}{response.statusCode()})")
        }
        return response.body()
    }

    private fun env(key: String): String = System.getenv(key)?.trim().orEmpty()

    private fun escape(value: String): String =
        value.replace("\\", "\\\\").replace("\"", "\\\"")
}
KOTLIN . "\n";
    }

    private function testTemplate(string $package, string $classPrefix): string
    {
        return <<<KOTLIN
package {$package}

import {$package}.controllers.{$classPrefix}Controller
import {$package}.models.{$classPrefix}Model

fun main() {
    val controller = {$classPrefix}Controller({$classPrefix}Model())

    val missingArgsFailed = runCatching { controller.execute("", "") }
        .exceptionOrNull() is IllegalArgumentException
    check(missingArgsFailed) { "Expected IllegalArgumentException for missing processId/atomId" }

    val missingCredsFailed = runCatching { controller.processes() }
        .exceptionOrNull() is IllegalStateException
    check(missingCredsFailed) { "Expected IllegalStateException when credentials are unset" }

    println("{$classPrefix}ModuleTest passed.")
}
KOTLIN . "\n";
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
