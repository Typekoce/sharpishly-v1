<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

class AgenticModel {
    private string $storageFile;

    public function __construct(?string $storageFile = null) {
        $this->storageFile = $storageFile ?? PROJECT_ROOT . '/storage/agentic/agentic_store.json';
        if (!is_dir(dirname($this->storageFile))) {
            mkdir(dirname($this->storageFile), 0750, true);
        }
        if (!file_exists($this->storageFile)) {
            $this->saveStore(['agents' => []]);
        }
    }

    public function listAgents(): array {
        $store = $this->loadStore();
        return array_values($store['agents']);
    }

    public function createAgent(string $name, string $role, string $model): array {
        $store = $this->loadStore();
        $id = 'agent_' . substr(bin2hex(random_bytes(4)), 0, 8);
        $now = date('c');

        $agent = [
            'id' => $id,
            'name' => $name,
            'role' => $role !== '' ? $role : 'General Assistant',
            'model' => $model !== '' ? $model : 'default',
            'status' => 'idle',
            'created_at' => $now,
            'logs' => [
                "[{$now}] Agent '{$name}' created (model: {$model})."
            ]
        ];

        $store['agents'][$id] = $agent;
        $this->saveStore($store);

        return $agent;
    }

    public function updateStatus(string $id, string $status): void {
        $store = $this->loadStore();
        if (!isset($store['agents'][$id])) {
            throw new RuntimeException("Agent '{$id}' not found.");
        }

        $store['agents'][$id]['status'] = $status;
        $store['agents'][$id]['logs'][] = '[' . date('c') . "] Status changed to {$status}.";
        $this->saveStore($store);
    }

    public function deleteAgent(string $id): void {
        $store = $this->loadStore();
        if (!isset($store['agents'][$id])) {
            throw new RuntimeException("Agent '{$id}' not found.");
        }

        unset($store['agents'][$id]);
        $this->saveStore($store);
    }

    public function runTask(string $id, string $prompt): string {
        $store = $this->loadStore();
        if (!isset($store['agents'][$id])) {
            throw new RuntimeException("Agent '{$id}' not found.");
        }

        $agent = &$store['agents'][$id];
        $timestamp = date('c');
        $agent['status'] = 'running';

        $response = "[{$timestamp}] Agent '{$agent['name']}' processed task:
"
            . "  Prompt: {$prompt}
"
            . "  Role: {$agent['role']}
"
            . "  Model: {$agent['model']}
"
            . "  Result: Task accepted and executed successfully.";

        $agent['logs'][] = "[{$timestamp}] TASK: {$prompt}";
        $agent['logs'][] = "[{$timestamp}] RESULT: Completed successfully.";
        $agent['status'] = 'idle';

        $this->saveStore($store);
        return $response;
    }

    public function getLogs(string $id): array {
        $store = $this->loadStore();
        if (!isset($store['agents'][$id])) {
            throw new RuntimeException("Agent '{$id}' not found.");
        }

        return $store['agents'][$id]['logs'] ?? [];
    }

    private function loadStore(): array {
        $raw = file_get_contents($this->storageFile);
        $data = json_decode($raw ?: '{}', true);
        if (!is_array($data) || !isset($data['agents']) || !is_array($data['agents'])) {
            return ['agents' => []];
        }
        return $data;
    }

    private function saveStore(array $data): void {
        file_put_contents($this->storageFile, json_encode($data, JSON_PRETTY_PRINT), LOCK_EX);
    }
}
