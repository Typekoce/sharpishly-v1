<?php

declare(strict_types=1);

namespace App\Models;

use App\Exceptions\JiraException;
use InvalidArgumentException;
use RuntimeException;

class JiraModel extends BaseModel
{
    public const SERVICE_ACTIONS = [
        'projects' => [
            'ListProjects',
            'CreateProject',
            'GetProject',
            'DeleteProject',
        ],
        'issues' => [
            'SearchIssues',
            'CreateIssue',
            'GetIssue',
            'UpdateIssue',
            'TransitionIssue',
            'DeleteIssue',
            'AddComment',
        ],
        'boards' => [
            'ListBoards',
            'CreateBoard',
            'GetBoard',
        ],
        'sprints' => [
            'ListSprints',
            'CreateSprint',
            'StartSprint',
            'CloseSprint',
        ],
        'users' => [
            'GetMyself',
            'ListUsers',
            'CreateUser',
        ],
        'webhooks' => [
            'ListWebhooks',
            'RegisterWebhook',
            'DeleteWebhook',
        ],
    ];

    private const MAX_ITEMS_PER_BUCKET = 500;
    private const MAX_BODY_BYTES = 262144;

    private string $storageDir;
    private string $stateFile;
    private string $lockFile;

    public function __construct()
    {
        parent::__construct();

        $dir = method_exists($this, 'storage')
            ? (string) $this->storage('jira')
            : dirname(__DIR__, 2) . '/storage/jira';

        $this->ensureDir($dir);
        $this->storageDir = rtrim($dir, '/');
        $this->stateFile  = $this->storageDir . '/state.json';
        $this->lockFile   = $this->stateFile . '.lock';
    }

    public function hasService(string $service): bool
    {
        return isset(self::SERVICE_ACTIONS[$service]);
    }

    public function supportedActions(string $service): array
    {
        return self::SERVICE_ACTIONS[$service] ?? [];
    }

    public function isReadOnly(string $action): bool
    {
        return (bool) preg_match('/^(List|Get|Search)/', $action);
    }

    public function dispatch(string $service, string $action, array $params): array
    {
        if (!$this->hasService($service)) {
            throw new JiraException('INVALID_SERVICE', "Unknown Jira service '{$service}'.", 400);
        }
        if (!in_array($action, self::SERVICE_ACTIONS[$service], true)) {
            throw new JiraException('INVALID_ACTION', "Unsupported action '{$action}' for '{$service}'.", 400);
        }

        $lock = fopen($this->lockFile, 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            throw new RuntimeException('Could not acquire Jira state lock.');
        }

        try {
            $state = $this->loadState();
            $dirty = false;

            $payload = match ($service) {
                'projects' => $this->simulateProjects($action, $params, $state, $dirty),
                'issues'   => $this->simulateIssues($action, $params, $state, $dirty),
                'boards'   => $this->simulateBoards($action, $params, $state, $dirty),
                'sprints'  => $this->simulateSprints($action, $params, $state, $dirty),
                'users'    => $this->simulateUsers($action, $params, $state, $dirty),
                'webhooks' => $this->simulateWebhooks($action, $params, $state, $dirty),
            };

            if ($dirty || !$this->isReadOnly($action)) {
                $this->saveState($state);
            }

            return $payload;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    // -------------------------------------------------------------------------
    // Projects
    // -------------------------------------------------------------------------
    private function simulateProjects(string $action, array $params, array &$state, bool &$dirty): array
    {
        $projects = &$state['projects'];
        if (!is_array($projects)) {
            $projects = [];
        }

        return match ($action) {
            'ListProjects' => ['values' => array_values($projects)],
            'CreateProject' => (function () use ($params, &$projects): array {
                $key  = $this->projectKey($params);
                $name = $this->requireScalar($params, ['name'], 'name');
                if (isset($projects[$key])) {
                    throw new JiraException('PROJECT_EXISTS', "Project key '{$key}' already exists.", 409);
                }
                $proj = [
                    'id'          => (string) random_int(10000, 99999),
                    'key'         => $key,
                    'name'        => $this->boundedText($name),
                    'projectType' => $this->scalarParam($params, ['projectTypeKey', 'type'], 'software'),
                    'lead'        => $this->scalarParam($params, ['lead'], 'admin'),
                    'nextIssue'   => 1,
                    'createdAt'   => gmdate('c'),
                ];
                $projects[$key] = $proj;
                $this->capAssoc($projects);
                return $proj;
            })(),
            'GetProject' => (function () use ($params, $projects): array {
                $key = $this->projectKey($params);
                if (!isset($projects[$key])) {
                    throw new JiraException('NOT_FOUND', "Project '{$key}' not found.", 404);
                }
                return $projects[$key];
            })(),
            'DeleteProject' => (function () use ($params, &$projects): array {
                $key = $this->projectKey($params);
                if (!isset($projects[$key])) {
                    throw new JiraException('NOT_FOUND', "Project '{$key}' not found.", 404);
                }
                unset($projects[$key]);
                return ['deleted' => true, 'key' => $key];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Issues
    // -------------------------------------------------------------------------
    private function simulateIssues(string $action, array $params, array &$state, bool &$dirty): array
    {
        $issues = &$state['issues'];
        $projects = &$state['projects'];
        if (!is_array($issues)) {
            $issues = [];
        }

        return match ($action) {
            'SearchIssues' => (function () use ($params, $issues): array {
                $projectFilter = strtoupper(trim($this->scalarParam($params, ['project', 'projectKey'], '')));
                $statusFilter  = strtolower(trim($this->scalarParam($params, ['status'], '')));
                $matches = [];

                foreach ($issues as $issue) {
                    if ($projectFilter !== '' && ($issue['project'] ?? '') !== $projectFilter) {
                        continue;
                    }
                    if ($statusFilter !== '' && strtolower((string) ($issue['fields']['status'] ?? '')) !== $statusFilter) {
                        continue;
                    }
                    $matches[] = $issue;
                }

                return ['total' => count($matches), 'issues' => $matches];
            })(),
            'CreateIssue' => (function () use ($params, &$projects, &$issues): array {
                $key = $this->projectKey($params);
                if (!isset($projects[$key])) {
                    throw new JiraException('PROJECT_NOT_FOUND', "Project '{$key}' does not exist.", 404);
                }
                $summary = $this->requireScalar($params, ['summary'], 'summary');
                $seq = (int) ($projects[$key]['nextIssue'] ?? 1);
                $projects[$key]['nextIssue'] = $seq + 1;
                $issueKey = "{$key}-{$seq}";

                $issue = [
                    'id'     => (string) random_int(100000, 999999),
                    'key'    => $issueKey,
                    'project'=> $key,
                    'fields' => [
                        'summary'     => $this->boundedText($summary),
                        'description' => $this->boundedText($this->scalarParam($params, ['description'], '')),
                        'issueType'   => $this->scalarParam($params, ['issueType', 'type'], 'Task'),
                        'priority'    => $this->scalarParam($params, ['priority'], 'Medium'),
                        'status'      => 'To Do',
                        'assignee'    => $this->scalarParam($params, ['assignee'], 'unassigned'),
                        'comments'    => [],
                    ],
                    'createdAt' => gmdate('c'),
                    'updatedAt' => gmdate('c'),
                ];

                $issues[$issueKey] = $issue;
                $this->capAssoc($issues);
                return ['id' => $issue['id'], 'key' => $issueKey, 'issue' => $issue];
            })(),
            'GetIssue' => (function () use ($params, $issues): array {
                $key = $this->issueKey($params);
                if (!isset($issues[$key])) {
                    throw new JiraException('NOT_FOUND', "Issue '{$key}' not found.", 404);
                }
                return $issues[$key];
            })(),
            'UpdateIssue' => (function () use ($params, &$issues): array {
                $key = $this->issueKey($params);
                if (!isset($issues[$key])) {
                    throw new JiraException('NOT_FOUND', "Issue '{$key}' not found.", 404);
                }
                foreach (['summary', 'description', 'priority', 'assignee'] as $field) {
                    if (isset($params[$field]) && is_scalar($params[$field])) {
                        $issues[$key]['fields'][$field] = $this->boundedText(trim((string) $params[$field]));
                    }
                }
                $issues[$key]['updatedAt'] = gmdate('c');
                return $issues[$key];
            })(),
            'TransitionIssue' => (function () use ($params, &$issues): array {
                $key = $this->issueKey($params);
                if (!isset($issues[$key])) {
                    throw new JiraException('NOT_FOUND', "Issue '{$key}' not found.", 404);
                }
                $transition = $this->requireScalar($params, ['transition', 'status', 'to'], 'transition');
                $allowed = [
                    'start_progress' => 'In Progress',
                    'in_progress'    => 'In Progress',
                    'review'         => 'In Review',
                    'done'           => 'Done',
                    'reopen'         => 'To Do',
                ];
                $normalized = strtolower(str_replace([' ', '-'], '_', $transition));
                $targetStatus = $allowed[$normalized] ?? $transition;

                $issues[$key]['fields']['status'] = $targetStatus;
                $issues[$key]['updatedAt'] = gmdate('c');
                return ['key' => $key, 'transition' => $transition, 'status' => $targetStatus];
            })(),
            'DeleteIssue' => (function () use ($params, &$issues): array {
                $key = $this->issueKey($params);
                if (!isset($issues[$key])) {
                    throw new JiraException('NOT_FOUND', "Issue '{$key}' not found.", 404);
                }
                unset($issues[$key]);
                return ['deleted' => true, 'key' => $key];
            })(),
            'AddComment' => (function () use ($params, &$issues): array {
                $key  = $this->issueKey($params);
                $body = $this->boundedText($this->requireScalar($params, ['body', 'comment'], 'body'));
                if (!isset($issues[$key])) {
                    throw new JiraException('NOT_FOUND', "Issue '{$key}' not found.", 404);
                }
                $comment = [
                    'id'        => 'cmt_' . bin2hex(random_bytes(5)),
                    'body'      => $body,
                    'createdAt' => gmdate('c'),
                ];
                $issues[$key]['fields']['comments'][] = $comment;
                $issues[$key]['updatedAt'] = gmdate('c');
                return $comment;
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Boards (Agile)
    // -------------------------------------------------------------------------
    private function simulateBoards(string $action, array $params, array &$state, bool &$dirty): array
    {
        $boards = &$state['boards'];
        if (!is_array($boards)) {
            $boards = [];
        }

        return match ($action) {
            'ListBoards' => ['values' => array_values($boards)],
            'CreateBoard' => (function () use ($params, &$boards): array {
                $name = $this->requireScalar($params, ['name'], 'name');
                $id = (string) random_int(1, 9999);
                $board = [
                    'id'         => (int) $id,
                    'name'       => $this->boundedText($name),
                    'type'       => $this->scalarParam($params, ['type'], 'scrum'),
                    'projectKey' => $this->projectKey($params),
                ];
                $boards[$id] = $board;
                $this->capAssoc($boards);
                return $board;
            })(),
            'GetBoard' => (function () use ($params, $boards): array {
                $id = $this->requireScalar($params, ['boardId', 'id'], 'boardId');
                if (!isset($boards[$id])) {
                    throw new JiraException('NOT_FOUND', "Board '{$id}' not found.", 404);
                }
                return $boards[$id];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Sprints (Agile)
    // -------------------------------------------------------------------------
    private function simulateSprints(string $action, array $params, array &$state, bool &$dirty): array
    {
        $sprints = &$state['sprints'];
        if (!is_array($sprints)) {
            $sprints = [];
        }

        return match ($action) {
            'ListSprints' => ['values' => array_values($sprints)],
            'CreateSprint' => (function () use ($params, &$sprints): array {
                $name = $this->requireScalar($params, ['name'], 'name');
                $id = (string) random_int(100, 99999);
                $sprint = [
                    'id'        => (int) $id,
                    'name'      => $this->boundedText($name),
                    'state'     => 'future',
                    'boardId'   => (int) ($params['boardId'] ?? 1),
                    'createdAt' => gmdate('c'),
                ];
                $sprints[$id] = $sprint;
                $this->capAssoc($sprints);
                return $sprint;
            })(),
            'StartSprint' => $this->transitionSprint($params, $sprints, 'active'),
            'CloseSprint' => $this->transitionSprint($params, $sprints, 'closed'),
        };
    }

    private function transitionSprint(array $params, array &$sprints, string $targetState): array
    {
        $id = $this->requireScalar($params, ['sprintId', 'id'], 'sprintId');
        if (!isset($sprints[$id])) {
            throw new JiraException('NOT_FOUND', "Sprint '{$id}' not found.", 404);
        }
        $sprints[$id]['state'] = $targetState;
        $sprints[$id]['updatedAt'] = gmdate('c');
        return $sprints[$id];
    }

    // -------------------------------------------------------------------------
    // Users
    // -------------------------------------------------------------------------
    private function simulateUsers(string $action, array $params, array &$state, bool &$dirty): array
    {
        $users = &$state['users'];
        if (!is_array($users)) {
            $users = [];
        }

        return match ($action) {
            'GetMyself' => [
                'accountId'   => 'acct-sharpishly-local',
                'displayName' => 'Paul McIntosh',
                'email'       => 'paul@sharpishly.com',
                'active'      => true,
            ],
            'ListUsers' => ['values' => array_values($users)],
            'CreateUser' => (function () use ($params, &$users): array {
                $email = strtolower($this->requireScalar($params, ['email'], 'email'));
                if (isset($users[$email])) {
                    throw new JiraException('USER_EXISTS', "User '{$email}' already exists.", 409);
                }
                $user = [
                    'accountId'   => 'acct_' . bin2hex(random_bytes(5)),
                    'email'       => $email,
                    'displayName' => $this->boundedText($this->scalarParam($params, ['displayName', 'name'], $email)),
                    'active'      => true,
                ];
                $users[$email] = $user;
                $this->capAssoc($users);
                return $user;
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Webhooks
    // -------------------------------------------------------------------------
    private function simulateWebhooks(string $action, array $params, array &$state, bool &$dirty): array
    {
        $hooks = &$state['webhooks'];
        if (!is_array($hooks)) {
            $hooks = [];
        }

        return match ($action) {
            'ListWebhooks' => ['values' => array_values($hooks)],
            'RegisterWebhook' => (function () use ($params, &$hooks): array {
                $url = $this->requireScalar($params, ['url'], 'url');
                $id  = 'wh_' . bin2hex(random_bytes(5));
                $hook = [
                    'id'        => $id,
                    'name'      => $this->scalarParam($params, ['name'], 'sharpishly-hook'),
                    'url'       => $url,
                    'events'    => is_array($params['events'] ?? null) ? $params['events'] : ['jira:issue_created'],
                    'enabled'   => true,
                    'createdAt' => gmdate('c'),
                ];
                $hooks[$id] = $hook;
                $this->capAssoc($hooks);
                return $hook;
            })(),
            'DeleteWebhook' => (function () use ($params, &$hooks): array {
                $id = $this->requireScalar($params, ['id', 'webhookId'], 'id');
                if (!isset($hooks[$id])) {
                    throw new JiraException('NOT_FOUND', "Webhook '{$id}' not found.", 404);
                }
                unset($hooks[$id]);
                return ['deleted' => true, 'id' => $id];
            })(),
        };
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------
    private function projectKey(array $params): string
    {
        $key = strtoupper($this->requireScalar($params, ['projectKey', 'key', 'project'], 'projectKey'));
        if (preg_match('/^[A-Z][A-Z0-9_]{1,15}$/', $key) !== 1) {
            throw new JiraException('INVALID_PROJECT_KEY', 'Project key must match ^[A-Z][A-Z0-9_]{1,15}$.', 400);
        }
        return $key;
    }

    private function issueKey(array $params): string
    {
        $key = strtoupper($this->requireScalar($params, ['issueKey', 'key', 'issueId'], 'issueKey'));
        if (preg_match('/^[A-Z][A-Z0-9_]{1,15}-[1-9][0-9]*$/', $key) !== 1) {
            throw new JiraException('INVALID_ISSUE_KEY', 'Invalid Jira issue key format.', 400);
        }
        return $key;
    }

    private function boundedText(string $text): string
    {
        if (strlen($text) > self::MAX_BODY_BYTES) {
            throw new JiraException('PAYLOAD_TOO_LARGE', 'Text exceeds maximum size.', 413);
        }
        return $text;
    }

    private function requireScalar(array $params, array $keys, string $label): string
    {
        $val = $this->scalarParam($params, $keys, '');
        if ($val === '') {
            throw new JiraException('MISSING_PARAMETER', "{$label} is required.", 400);
        }
        return $val;
    }

    private function scalarParam(array $params, array $keys, string $default): string
    {
        foreach ($keys as $key) {
            if (!array_key_exists($key, $params) || $params[$key] === null) {
                continue;
            }
            if (!is_scalar($params[$key])) {
                throw new InvalidArgumentException("Parameter '{$key}' must be a scalar.");
            }
            $val = trim((string) $params[$key]);
            if ($val !== '') {
                return $val;
            }
        }
        return $default;
    }

    private function capAssoc(array &$items): void
    {
        if (count($items) > self::MAX_ITEMS_PER_BUCKET) {
            $items = array_slice($items, -self::MAX_ITEMS_PER_BUCKET, null, true);
        }
    }

    private function loadState(): array
    {
        $default = [
            'projects' => [],
            'issues'   => [],
            'boards'   => [],
            'sprints'  => [],
            'users'    => [],
            'webhooks' => [],
        ];
        if (!is_file($this->stateFile)) {
            return $default;
        }
        $decoded = json_decode((string) file_get_contents($this->stateFile), true);
        return is_array($decoded) ? array_replace_recursive($default, $decoded) : $default;
    }

    private function saveState(array $state): void
    {
        $tmp  = $this->stateFile . '.tmp.' . bin2hex(random_bytes(4));
        $json = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $fh   = fopen($tmp, 'wb');
        if ($fh === false) {
            throw new RuntimeException('Failed to open temp Jira state file.');
        }
        try {
            if (fwrite($fh, $json . PHP_EOL) === false) {
                throw new RuntimeException('Failed to write Jira state.');
            }
            fflush($fh);
            if (function_exists('fsync')) {
                @fsync($fh);
            }
        } finally {
            fclose($fh);
        }
        if (!rename($tmp, $this->stateFile)) {
            @unlink($tmp);
            throw new RuntimeException('Failed to persist Jira state.');
        }
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Cannot create storage dir: {$dir}");
        }
    }
}
