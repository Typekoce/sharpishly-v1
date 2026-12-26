# Sharpishly Project Context & Architectural Rules

## Core Tenets
1. **MVC Architecture & Model Abstraction Layer:** Strict separation between Views, Controllers, Models, and Services. **All database interactivity and data operations must be handled exclusively via the associated Model** (acting as an abstraction layer). Controllers must never interact directly with the database, database connections, SQL, or `App\Services\Db`; all data access must be delegated to the relevant Model or to a Service that itself uses Models/data mappers.
2. **DRY & Modular Simplicity:** Reusable methods, thin controllers, and clean service abstractions. Avoid over-engineering, code duplication, and unnecessary complexity. Code must be broken down into small, single-responsibility reusable methods adhering strictly to the established MVC pattern.
3. **Zero Third-Party Dependencies (PHP Backend):** No third-party libraries, application frameworks, or external runtime dependencies allowed locally in PHP. Native PHP 8.2+ features only.
   - **Strictly Prohibited:** Laravel, Symfony, Illuminate packages, or any composer dependencies in local environments. Composer is restricted strictly to GitHub Actions CI/CD pipelines.
   - **Required Namespace & Structure:** All native controllers must follow the project's custom namespace format:
     ```php
<?php

namespace App\Controllers;

use App\Models\TodoModel;

class TodoController extends BaseController {

    public function index(){

        $this->json([
            'class'  => __CLASS__,
            'method' => __FUNCTION__,
            'file'   => __FILE__
        ]);
    }

    public function create(): void
    {
        $data = $this->getPost();

        $title = trim((string) ($data['title'] ?? ''));
        $description = trim((string) ($data['description'] ?? ''));

        if ($title === '') {
            $this->json([
                'success' => false,
                'error'   => 'Title is required.'
            ], 422);
        }

        if (mb_strlen($title) > 255) {
            $this->json([
                'success' => false,
                'error'   => 'Title must be 255 characters or fewer.'
            ], 422);
        }

        $model = new TodoModel();

        try {
            $save = [
                'title' => $title,
                'description' => $description,
                'source_id' =>  1
            ];

            //$this->json($save);
            $record = $model->createTodo($save);

            $this->json([
                'success' => true,
                'record'  => $record
            ]);
        } catch (\Throwable $e) {
            $this->logger->error($e->getMessage());

            $this->json([
                'success' => false,
                'error'   => 'Unable to create record.'
            ], 500);
        }
    }

    public function read(): void
    {
        $m = new TodoModel;
        $r = $m->readTodo();

        $this->json([
            'class'   => __CLASS__,
            'method'  => __FUNCTION__,
            'file'    => __FILE__,
            'records' => $r
        ]);
    }

    public function update(){

        $this->json([
            'class'  => __CLASS__,
            'method' => __FUNCTION__,
            'file'   => __FILE__
        ]);
    }

    public function delete(){

        $this->json([
            'class'  => __CLASS__,
            'method' => __FUNCTION__,
            'file'   => __FILE__
        ]);
    }
}

<?php

namespace App\Models;

use App\Services\Db;
use App\Services\Logger;
use App\Services\Smarty;
use App\Services\Location;

class BaseModel {

    public $db;
    public $logger;
    public $smarty;
    public $location;

    public function __construct(){

        if (!$this->db) {
            $this->db = new Db(get_env(), $this->logger);
        }
        $this->smarty = new Smarty();
        $this->location = new Location(); 
    }

    public function root(){

        return dirname(__DIR__, 3);

    }

    public function storage($dir){

        return $this->root() . '/php/src/cmd/storage/' . $dir;

    }

    public function readJob($folder='jobs',$file='todo'){

        $storagePath = $this->storage($folder);

        $file = $storagePath . "/" . $file .".json";

        if(file_exists($file)){

            $job = file_get_contents($file);

            $job = json_decode($job,TRUE);

            $job['action'] = FALSE;

        } else {

            $job = array('error' => 'File does not exist:' . $file);

        }

        return $job;
    }

    public function template($data){
        
        if(file_exists($file = $data['message'])){
            $data[__FUNCTION__] = file_get_contents($file);

        };
        return $data;
    }

    public function create(){

        try {
            $conditions = [
                'tbl'   => $this->tbl,
                'order' => ['id' => 'DESC']
            ];

            if (!empty($id)) {
                $conditions['where'] = ['id' => $id];
            }

            return $this->db->find($conditions);
        } catch (Throwable $e) {
            return [
                'error'   => true,
                'message' => $e->getMessage()
            ];
        }

    }

    public function read($conditions){

        try {

            if (!empty($id)) {
                $conditions['where'] = ['id' => $id];
            }

            return $this->db->find($conditions);
        } catch (Throwable $e) {
            return [
                'error'   => true,
                'message' => $e->getMessage()
            ];
        }    

    }

    public function update($tbl,$conditions){

        try {
            return $this->db->save($tbl,$conditions);
        } catch (Throwable $e) {
            return [
                'error'   => true,
                'message' => $e->getMessage()
            ];
        }    

    }

    public function delete(){

        try {
            $conditions = [
                'tbl'   => $this->tbl,
                'order' => ['id' => 'DESC']
            ];

            if (!empty($id)) {
                $conditions['where'] = ['id' => $id];
            }

            return $this->db->find($conditions);
        } catch (Throwable $e) {
            return [
                'error'   => true,
                'message' => $e->getMessage()
            ];
        }    

    }

}
<?php

namespace App\Controllers;

use App\Services\Session;
use App\Services\Logger;
use App\Services\Db;
use App\Services\Location;

class BaseController {

    public Session $session;
    public Logger $logger;
    public Db $db;
    public Location $location;

    public function __construct(){
        $this->session = Session::getInstance();
        $this->logger  = new Logger();
        $this->db      = new Db(get_env(), $this->logger);
        $this->location = new Location();
    }
    
    protected function json(array $data, int $code = 200): void
    {
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code($code);
        }
        echo json_encode(
            $data,
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
        );
        exit;
    }

    public function getPost(): array
    {
        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';

        if (str_contains($contentType, 'application/json')) {
            $raw = file_get_contents('php://input');
            $data = json_decode($raw ?: '', true);

            return is_array($data) ? $data : [];
        }

        return $_POST ?? [];
    }

}

<?php

namespace App\Models;

use App\Services\Db;
use App\Services\Logger;

class BaseModel {

    public $db;
    public $logger;


    public function __construct(){

        if (!$this->db) {
            $this->db = new Db(get_env(), $this->logger);
        } 
    }

    public function root(){

        return dirname(__DIR__, 3);

    }

    public function storage($dir){

        return $this->root() . '/php/src/cmd/storage/' . $dir;

    }

    public function readJob($folder='jobs',$file='todo'){

        $storagePath = $this->storage($folder);

        $file = $storagePath . "/" . $file .".json";

        if(file_exists($file)){

            $job = file_get_contents($file);

            $job = json_decode($job,TRUE);

            $job['action'] = FALSE;

        } else {

            $job = array('error' => 'File does not exist:' . $file);

        }

        return $job;
    }

}


<?php
declare(strict_types=1);

namespace App\Services;

use App\Services\Location;
use RuntimeException;

abstract class BaseService
{
    public string $uploadPath;
    public Location $location;
    protected string $aiEndpoint;
    protected string $logFile;

    public function __construct()
    {
        $this->location = new Location();
        $this->uploadPath = $this->location->storage('uploads');
        $this->logFile = $this->location->logs('app.log');
        $this->aiEndpoint = getenv('AI_ENDPOINT') ?: 'http://ai:8000';

        $this->ensureDirectoryExists($this->uploadPath);
        $this->ensureDirectoryExists(dirname($this->logFile));
    }

    protected function postJson(string $url, array $data): array
    {
        $payload = json_encode($data);
        $ch = curl_init($url);

        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST  => "POST",
            CURLOPT_POSTFIELDS     => $payload,
            CURLOPT_TIMEOUT        => 30,
            CURLOPT_HTTPHEADER     => [
                'Content-Type: application/json',
                'Content-Length: ' . strlen((string) $payload),
            ],
        ]);

        $response = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error    = curl_error($ch);
        curl_close($ch);

        if ($error) {
            $this->log("CURL Error during Handshake: $error", 'ERROR');
        }

        return [
            'code' => $httpCode,
            'body' => $response,
        ];
    }

    private function ensureDirectoryExists(string $path): void
    {
        if (!is_dir($path)) {
            if (!mkdir($path, 0775, true) && !is_dir($path)) {
                throw new RuntimeException("BaseService: Failed to create directory: $path");
            }
        }
    }

    protected function log(string $message, string $level = 'INFO', array $context = []): void
    {
        $date = date('Y-m-d H:i:s');
        $jsonContext = !empty($context) ? ' ' . json_encode($context) : '';
        $formatted = "[$date] [$level] $message$jsonContext" . PHP_EOL;
        file_put_contents($this->logFile, $formatted, FILE_APPEND);
    }

    /**
     * Standard cURL execution for service integrations.
     * When $withStatus is true, returns ['status' => int, 'body' => array] on transport success.
     */
    protected function curlRequest(
        string $url,
        string $method,
        array $headers = [],
        array $data = [],
        bool $withStatus = false
    ): ?array {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CUSTOMREQUEST  => $method,
            CURLOPT_TIMEOUT        => 15,
        ]);

        if (!empty($data) && in_array($method, ['POST', 'PUT', 'PATCH'], true)) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
        }

        if (!empty($headers)) {
            curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        }

        $raw    = curl_exec($ch);
        $errno  = curl_errno($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($errno !== 0 || $raw === false) {
            return null;
        }

        $decoded = json_decode($raw, true);
        $body = is_array($decoded) ? $decoded : ['raw' => $raw];

        return $withStatus ? ['status' => $status, 'body' => $body] : $body;
    }
}
<?php

declare(strict_types=1);

namespace App\Services;

use PDO;
use PDOException;
use Throwable;

/**
 * Db - MySQL Production Service
 * Optimized for Docker internal networking.
 */
class Db
{
    private PDO $pdo;
    public $logger;

/**
 * web/php/src/Services/Db.php
 */
public function __construct(array $config, $logger = null)
{
    $this->logger = $logger;

    //echo "<pre>";
	//print(DB_HOST);
	//print_r($GLOBALS);die();
    $host = DB_HOST;
    $db   = DB_NAME;
    $user = DB_USER;
    $pass = DB_PASS;

    $dsn = "mysql:host={$host};dbname={$db};charset=utf8mb4";

    $options = [
        \PDO::ATTR_ERRMODE            => \PDO::ERRMODE_EXCEPTION,
        \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC,
        \PDO::ATTR_EMULATE_PREPARES   => false,
        \PDO::ATTR_TIMEOUT            => 5,
    ];

    try {
        // Now $user and $pass are guaranteed strings (even if empty)
        $this->pdo = new \PDO($dsn, $user, $pass, $options);
    } catch (\PDOException $e) {
        if ($this->logger) {
            $this->logger->error("Database connection failed: " . $e->getMessage());
        }
        // Updated message to reflect native grounding
        throw new \Exception("Database Connection Failed: " . $e->getMessage());
    }
}

    /**
     * Cross-references input data against actual DB columns to prevent 1054 errors.
     */
    private function filterData(string $table, array $data): array
    {
        try {
            $stmt = $this->pdo->prepare("DESCRIBE `$table`");
            $stmt->execute();
            $existingColumns = $stmt->fetchAll(PDO::FETCH_COLUMN);

            // Return only keys that actually exist in the database table
            return array_intersect_key($data, array_flip($existingColumns));
        } catch (Throwable $e) {
            error_log("Schema Check Failed for table '$table': " . $e->getMessage());
            return $data; // Fallback
        }
    }

    /**
     * UPSERT logic with defensive column filtering.
     */
    public function save(string $table, array $data): int|bool
    {
        $data = $this->filterData($table, $data);

        if (empty($data)) {
            error_log("Db::save aborted: No valid columns found for table '$table'");
            return false;
        }

        $columns     = implode('`, `', array_keys($data));
        $placeholders = implode(', ', array_fill(0, count($data), '?'));

        $sql = "INSERT INTO `$table` (`$columns`) VALUES ($placeholders) 
                ON DUPLICATE KEY UPDATE ";

        $updates = [];
        foreach ($data as $col => $val) {
            $updates[] = "`$col` = VALUES(`$col`)";
        }
        $sql .= implode(', ', $updates);

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute(array_values($data));

        $id = $this->pdo->lastInsertId();
        return $id ? (int)$id : true;
    }

    /**
     * Automates 'CREATE TABLE' based on structured definitions.
     */
    public function createTable(string $table, string|array $definition): bool
    {
        if (is_array($definition)) {
            $parts = [];
            foreach ($definition as $column => $spec) {
                $key = strtoupper((string)$column);

                if (in_array($key, ['INDEX', 'FOREIGN KEY', 'PRIMARY KEY', 'UNIQUE'], true)) {
                    $parts[] = "$key $spec";
                } else {
                    $parts[] = "`$column` $spec";
                }
            }
            $columnSql = implode(",\n            ", $parts);
        } else {
            $columnSql = $definition;
        }

        $sql = "CREATE TABLE IF NOT EXISTS `$table` (
            $columnSql
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;";

        return $this->execute($sql);
    }

    public function columnExists(string $table, string $column): bool
    {
        try {
            $stmt = $this->pdo->prepare("SHOW COLUMNS FROM `$table` LIKE ?");
            $stmt->execute([$column]);
            return (bool)$stmt->fetch();
        } catch (Throwable $e) {
            return false;
        }
    }

    public function find(array $params): array
    {
        $tbl    = $params['tbl'] ?? '';
        $fields = isset($params['fields']) ? implode(', ', $params['fields']) : '*';
        $where  = "";
        $values = [];

        // Optional Join logic: defaults to empty string
        $join = "";
        if (!empty($params['join'])) {
            $j = $params['join'];
            // Default to INNER if no type provided
            $type = $j['type'] ?? 'INNER';
            $join = "$type JOIN `{$j['table']}` ON {$j['on']}";
        }

        if (!empty($params['where'])) {
            $conds = [];
            foreach ($params['where'] as $col => $val) {
                $conds[] = "`$col` = ?";
                $values[] = $val;
            }
            $where = "WHERE " . implode(' AND ', $conds);
        }

        $order = isset($params['order']) 
            ? "ORDER BY `" . key($params['order']) . "` " . current($params['order']) 
            : "";

        $limit = isset($params['limit']) 
            ? "LIMIT " . (int)$params['limit'] 
            : "";

        $sql = "SELECT $fields FROM `$tbl` $where $order $limit";

        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($values);

        return $stmt->fetchAll();
    }

    public function execute(string $sql, array $params = []): bool
    {
        return $this->pdo->prepare($sql)->execute($params);
    }

    public function lastInsertId(): string
    {
        return $this->pdo->lastInsertId();
    }

/**
 * Executes ALTER TABLE commands based on a structured array.
 * Supports ADD, MODIFY, and DROP operations safely.
 *
 * Example usage:
 * $this->db->alter([
 *     'jobs' => [
 *         'ADD' => [
 *             'processed_at' => 'TIMESTAMP NULL DEFAULT NULL',
 *             'embedding_model' => 'VARCHAR(100) DEFAULT NULL'
 *         ],
 *         'MODIFY' => [
 *             'status' => "ENUM('pending','processing','completed','failed','archived') DEFAULT 'pending'"
 *         ],
 *         'DROP' => ['old_column']
 *     ]
 * ]);
 */
public function alter(array $definitions): void
{
    foreach ($definitions as $table => $actions) {
        if (empty($actions) || !is_array($actions)) {
            continue;
        }

        $statements = [];

        foreach ($actions as $actionType => $columns) {
            $actionType = strtoupper(trim((string)$actionType));

            if (!in_array($actionType, ['ADD', 'MODIFY', 'DROP'], true)) {
                $this->logger->warning("Unknown ALTER action type: $actionType for table $table");
                continue;
            }

            if (!is_array($columns)) {
                continue;
            }

            foreach ($columns as $column => $spec) {
                if ($actionType === 'DROP') {
                    // For DROP, $column is actually the column name (key may be numeric)
                    $colName = is_string($column) ? $column : $spec;
                    $statements[] = "DROP COLUMN `$colName`";
                } 
                elseif ($actionType === 'MODIFY') {
                    $statements[] = "MODIFY COLUMN `$column` $spec";
                } 
                elseif ($actionType === 'ADD') {
                    $statements[] = "ADD COLUMN `$column` $spec";
                }
            }
        }

        if (!empty($statements)) {
            $sql = "ALTER TABLE `$table` " . implode(', ', $statements) . ";";

            try {
                $this->execute($sql);
                $this->logger->info("Database altered successfully", [
                    'table' => $table,
                    'statements' => $statements
                ]);
            } catch (\Throwable $e) {
                $this->logger->error("ALTER TABLE failed for $table", [
                    'sql' => $sql,
                    'error' => $e->getMessage()
                ]);
                throw $e;   // Re-throw so migration can fail visibly
            }
        }
    }
}
}

<?php

declare(strict_types=1);

namespace App\Models;

class ScaffoldModel extends BaseModel
{
    public function syncSchema(): array
    {
        $applied = [];
        $definitions = $this->getTableDefinitions();

        foreach ($definitions as $tableName => $schema) {
            $success = $this->db->createTable($tableName, $schema);
            $applied[] = $success 
                ? "✓ Table verified/created: $tableName" 
                : "✗ Failed to create table: $tableName";
        }

        return $applied;
    }

    public function getTableDefinitions(): array
    {
        return [
            'migrations' => [
                'id'             => 'INT AUTO_INCREMENT PRIMARY KEY',
                'migration_name' => 'VARCHAR(255) UNIQUE NOT NULL',
                'executed_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'batch'          => 'INT DEFAULT 1',
                'pref'           => 'VARCHAR(255) DEFAULT NULL',
                'content'        => 'LONGTEXT NULL DEFAULT NULL',
                'status'         => 'VARCHAR(255)',
            ],

            'users' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'username'   => 'VARCHAR(100) NOT NULL UNIQUE',
                'password'   => 'VARCHAR(255) NOT NULL',
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
                'status'     => 'VARCHAR(255)',
            ],

            'documents' => [
                'id'         => 'VARCHAR(36) PRIMARY KEY',
                'filename'   => 'VARCHAR(255) NOT NULL',
                'status'     => "ENUM('pending', 'processing', 'active', 'archived') DEFAULT 'pending'",
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
            ],

            'jobs' => [
                'id'                => 'INT AUTO_INCREMENT PRIMARY KEY',
                'payload'           => 'LONGTEXT NULL DEFAULT NULL',
                'status'            => "ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending'",
                'current_step'      => 'VARCHAR(255) DEFAULT NULL',
                'progress'          => 'INT DEFAULT 0',
                'created_at'        => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'finished_at'       => 'TIMESTAMP NULL DEFAULT NULL',
                'embedding_version' => 'VARCHAR(50) DEFAULT NULL',
                'processed_at'      => 'TIMESTAMP NULL DEFAULT NULL',
                'error_message'     => 'TEXT NULL',
                'pref'              => 'VARCHAR(255) DEFAULT NULL',
                'content'           => 'LONGTEXT NULL DEFAULT NULL',
            ],

            'vectors' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'job_id'     => 'INT NOT NULL',
                'embedding'  => 'JSON NOT NULL',
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
                'status'     => 'VARCHAR(255)',
            ],

            'knowledge_chunks' => [
                'id'              => 'VARCHAR(36) PRIMARY KEY',
                'document_id'     => 'VARCHAR(36) NOT NULL',
                'chunk_index'     => 'INT NOT NULL',
                'content_preview' => 'TEXT',
                'valid_from'      => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'valid_until'     => 'TIMESTAMP NULL DEFAULT NULL',
                'version_id'      => 'VARCHAR(50)',
                'pref'            => 'VARCHAR(255) DEFAULT NULL',
                'content'         => 'LONGTEXT NULL DEFAULT NULL',
                'status'          => 'VARCHAR(255)',
            ],

            'logs' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'level'      => 'VARCHAR(20)',
                'message'    => 'TEXT',
                'context'    => 'JSON',
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
                'status'     => 'VARCHAR(255)',
            ],

            'queries' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'title'      => 'VARCHAR(225)',
                'message'    => 'VARCHAR(225)',
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
                'status'     => 'VARCHAR(255)',
            ],

            'agent' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'title'      => 'VARCHAR(225)',
                'message'    => 'VARCHAR(225)',
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
                'status'     => 'VARCHAR(255)'
            ],

            'emails' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'title'      => 'VARCHAR(225)',
                'message'    => 'VARCHAR(225)',
                'email'      => 'VARCHAR(225)',
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
                'status'     => 'VARCHAR(255)'
            ],

            'agents' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'title'       => 'VARCHAR(225)',
                'agent_name'  => 'VARCHAR(225)',
                'category'    => 'VARCHAR(100) DEFAULT "career"',
                'summary'     => 'VARCHAR(255) NULL',
                'description' => 'VARCHAR(225)',
                'role'        => 'VARCHAR(225)',
                'message'     => 'VARCHAR(225)',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
                'status'      => 'VARCHAR(225)',
            ],

            'snapshots' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'title'       => 'VARCHAR(225)',
                'agent_name'  => 'VARCHAR(225)',
                'description' => 'VARCHAR(225)',
                'role'        => 'VARCHAR(225)',
                'message'     => 'VARCHAR(225)',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
                'status'      => 'VARCHAR(225)'
            ],

            'snapshot' => [
                'id'           => 'INT AUTO_INCREMENT PRIMARY KEY',
                'snapshots_id' => 'VARCHAR(225)',
                'title'        => 'VARCHAR(225)',
                'description'  => 'VARCHAR(225)',
                'page'         => 'VARCHAR(225)',
                'message'      => 'VARCHAR(225)',
                'created_at'   => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'         => 'VARCHAR(255) DEFAULT NULL',
                'content'      => 'LONGTEXT NULL DEFAULT NULL',
                'status'       => 'VARCHAR(255)'
            ],

            'google_tokens' => [
                'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                'user_id'       => 'INT NOT NULL',
                'provider'      => 'VARCHAR(50) NOT NULL',
                'access_token'  => 'TEXT NOT NULL',
                'refresh_token' => 'TEXT',
                'scopes'        => 'TEXT',
                'expires_at'    => 'TIMESTAMP NULL',
                'revoked_at'    => 'TIMESTAMP NULL',
                'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
            ],

            'oauth_tokens' => [
                'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                'user_id'       => 'INT NOT NULL',
                'provider'      => 'VARCHAR(50) NOT NULL',
                'access_token'  => 'TEXT NOT NULL',
                'refresh_token' => 'TEXT NULL',
                'scopes'        => 'TEXT NULL',
                'expires_at'    => 'TIMESTAMP NULL DEFAULT NULL',
                'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
            ],

            'hotmail_tokens' => [
                'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                'user_id'       => 'INT NOT NULL',
                'access_token'  => 'TEXT NOT NULL',
                'refresh_token' => 'TEXT NULL',
                'expires_at'    => 'TIMESTAMP NULL DEFAULT NULL',
                'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
            ],

            'aws_tokens' => [
                'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                'user_id'       => 'INT NOT NULL',
                'access_key'    => 'VARCHAR(255) NOT NULL',
                'secret_key'    => 'TEXT NOT NULL',
                'region'        => 'VARCHAR(50) DEFAULT "eu-west-1"',
                'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
            ],

            'indeed_tokens' => [
                'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                'user_id'       => 'INT NOT NULL',
                'access_token'  => 'TEXT NOT NULL',
                'expires_at'    => 'TIMESTAMP NULL DEFAULT NULL',
                'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
            ],

            'pentest_scans' => [
                'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                'target'        => 'VARCHAR(255) NOT NULL',
                'scan_type'     => 'VARCHAR(100) DEFAULT "diagnostics"',
                'results'       => 'LONGTEXT NULL DEFAULT NULL',
                'status'        => 'VARCHAR(50) DEFAULT "pending"',
                'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
            ],

            'terminal' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'filename'   => 'VARCHAR(225)',
                'command'    => 'VARCHAR(225)',
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
                'status'     => 'VARCHAR(255)'
            ],

            // PhD start
            'phd_projects' => [
                'id'                    => 'INT AUTO_INCREMENT PRIMARY KEY',
                'user_id'               => 'INT NOT NULL',
                'title'                 => 'VARCHAR(255) NOT NULL',
                'research_theme'        => 'VARCHAR(100) NOT NULL',
                'methodology'           => 'VARCHAR(100) DEFAULT NULL',
                'ethical_review_status' => "ENUM('not_required', 'pending', 'approved') DEFAULT 'not_required'",
                'created_at'            => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'            => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
                'pref'                  => 'VARCHAR(255) DEFAULT NULL',
                'content'               => 'LONGTEXT NULL DEFAULT NULL',
                'status'                => 'VARCHAR(255)',
            ],

            'phd_research_sources' => [
                'id'              => 'INT AUTO_INCREMENT PRIMARY KEY',
                'project_id'      => 'INT NOT NULL',
                'title'           => 'VARCHAR(255) NOT NULL',
                'authors'         => 'TEXT DEFAULT NULL',
                'doi_url'         => 'VARCHAR(255) DEFAULT NULL',
                'file_hash'       => 'VARCHAR(64) NOT NULL',
                'access_status'   => 'VARCHAR(50) DEFAULT "open"',
                'ingestion_state' => "ENUM('pending', 'queued', 'extracting', 'chunked', 'indexed', 'failed') DEFAULT 'pending'",
                'created_at'      => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'      => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
                'pref'            => 'VARCHAR(255) DEFAULT NULL',
                'content'         => 'LONGTEXT NULL DEFAULT NULL',
                'status'          => 'VARCHAR(255)',
            ],

            'phd_literature_chunks' => [
                'id'              => 'INT AUTO_INCREMENT PRIMARY KEY',
                'source_id'       => 'INT NOT NULL',
                'chunk_index'     => 'INT NOT NULL',
                'chunk_text'      => 'TEXT NOT NULL',
                'page_number'     => 'INT DEFAULT NULL',
                'vector_id'       => 'VARCHAR(128) NOT NULL',
                'embedding_model' => 'VARCHAR(64) NOT NULL',
                'checksum'        => 'VARCHAR(32) NOT NULL',
                'created_at'      => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'            => 'VARCHAR(255) DEFAULT NULL',
                'content'         => 'LONGTEXT NULL DEFAULT NULL',
                'status'          => 'VARCHAR(255)',
            ],

            'phd_research_notes' => [
                'id'                => 'INT AUTO_INCREMENT PRIMARY KEY',
                'project_id'        => 'INT NOT NULL',
                'source_id'         => 'INT NOT NULL',
                'chunk_id'          => 'INT DEFAULT NULL',
                'note_type'         => "ENUM('claim', 'methodology_critique', 'data_point', 'supervisor_feedback') DEFAULT 'claim'",
                'claim'             => 'TEXT NOT NULL',
                'evidence_location' => 'VARCHAR(100) DEFAULT NULL',
                'tags'              => 'VARCHAR(255) DEFAULT NULL',
                'confidence_score'  => 'DECIMAL(3,2) DEFAULT 1.00',
                'status'            => "ENUM('draft', 'verified', 'archived') DEFAULT 'draft'",
                'created_at'        => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'              => 'VARCHAR(255) DEFAULT NULL',
                'content'           => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // PhD end

            // todo
            'todo' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'source_id'   => 'INT NULL DEFAULT 0',
                'title'       => 'VARCHAR(255) DEFAULT NULL',
                'description' => 'VARCHAR(255) DEFAULT NULL',
                'status'      => 'VARCHAR(255) DEFAULT "pending"',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // todo end

            // sample start
            'sample' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'title'       => 'VARCHAR(255) DEFAULT NULL',
                'description' => 'VARCHAR(255) DEFAULT NULL',
                'status'      => 'VARCHAR(255) DEFAULT "pending"',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // sample end


            // timetable start
            'timetable' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'title'       => 'VARCHAR(255) DEFAULT NULL',
                'description' => 'VARCHAR(255) DEFAULT NULL',
                'status'      => 'VARCHAR(255) DEFAULT "pending"',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // timetable end


            // Integrations Workflows
            'integration_workflows' => [
                    'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                    'title'         => 'VARCHAR(255) NOT NULL',
                    'source_system' => 'VARCHAR(100) NOT NULL',
                    'target_system' => 'VARCHAR(100) NOT NULL',
                    'payload'       => 'LONGTEXT NULL',
                    'status'        => 'VARCHAR(50) DEFAULT "pending"',
                    'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                    'updated_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
                ],
            // Integrations Workflows
            
            // notes start
            'notes' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'todo_id'     => 'INT NOT NULL',
                'title'       => 'VARCHAR(255) DEFAULT NULL',
                'note'        => 'LONGTEXT NULL DEFAULT NULL',
                'status'      => 'VARCHAR(255) DEFAULT "active"',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // notes end

            // notifications start
            'notifications' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'source'      => 'VARCHAR(100) DEFAULT NULL',
                'title'       => 'VARCHAR(255) DEFAULT NULL',
                'description' => 'LONGTEXT NULL DEFAULT NULL',
                'status'      => 'VARCHAR(255) DEFAULT "unread"',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // notifications end
            
            // auth start
            'auth' => [
                'id'            => 'INT AUTO_INCREMENT PRIMARY KEY',
                'user_id'       => 'INT DEFAULT NULL',
                'provider'      => 'VARCHAR(32) NOT NULL DEFAULT "email"',
                'provider_uid'  => 'VARCHAR(255) DEFAULT NULL',
                'email'         => 'VARCHAR(255) DEFAULT NULL',
                'password_hash' => 'VARCHAR(255) DEFAULT NULL',
                'access_token'  => 'TEXT DEFAULT NULL',
                'refresh_token' => 'TEXT DEFAULT NULL',
                'expires_at'    => 'DATETIME DEFAULT NULL',
                'title'         => 'VARCHAR(255) DEFAULT NULL',
                'description'   => 'LONGTEXT NULL DEFAULT NULL',
                'status'        => 'VARCHAR(255) DEFAULT "active"',
                'pref'          => 'VARCHAR(255) DEFAULT NULL',
                'content'       => 'LONGTEXT NULL DEFAULT NULL',
                'created_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'    => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
            ],
            // auth end


            // projects start
            'projects' => [
                'id'          => 'INT AUTO_INCREMENT PRIMARY KEY',
                'todo_id'     => 'INT NULL DEFAULT NULL', // Foreign key linking to todo.id
                'source'      => 'VARCHAR(100) DEFAULT NULL',
                'title'       => 'VARCHAR(255) DEFAULT NULL',
                'description' => 'LONGTEXT NULL DEFAULT NULL',
                'status'      => 'VARCHAR(255) DEFAULT "unread"',
                'created_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'updated_at'  => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
                'pref'        => 'VARCHAR(255) DEFAULT NULL',
                'content'     => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // projects end

            // job_application_events start
            'job_application_events' => [
                'id'              => 'INT AUTO_INCREMENT PRIMARY KEY',
                'job_id'          => 'VARCHAR(100) NOT NULL',
                'event_type'      => 'VARCHAR(50) NOT NULL',
                'generation_mode' => 'VARCHAR(20) DEFAULT "live"',
                'rag_mocked'      => 'TINYINT DEFAULT 0',
                'status'          => 'VARCHAR(50) DEFAULT "pending"',
                'created_at'      => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'            => 'VARCHAR(255) DEFAULT NULL',
                'content'         => 'LONGTEXT NULL DEFAULT NULL',
            ],
            // job_application_events end

// Tiered Chat Memory Tables
            'realities' => [
                'id'         => 'INT AUTO_INCREMENT PRIMARY KEY',
                'session_id' => 'VARCHAR(255) NOT NULL',
                'title'      => 'VARCHAR(255) DEFAULT NULL',
                'status'     => "ENUM('active','archived') DEFAULT 'active'",
                'created_at' => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'       => 'VARCHAR(255) DEFAULT NULL',
                'content'    => 'LONGTEXT NULL DEFAULT NULL',
            ],

            'memory_anchors' => [
                'id'                      => 'INT AUTO_INCREMENT PRIMARY KEY',
                'reality_id'              => 'INT NOT NULL',
                'entity_name'             => 'VARCHAR(100) NOT NULL',
                'observed_state'          => 'TEXT NOT NULL',
                'confidence'              => 'FLOAT DEFAULT 1.0',
                'source_message_id'       => 'INT DEFAULT NULL',
                'observed_at'             => 'DATETIME DEFAULT CURRENT_TIMESTAMP',
                'superseded_by_anchor_id' => 'INT DEFAULT NULL',
                'status'                  => "ENUM('active','superseded','disputed') DEFAULT 'active'",
                'valid_from'              => 'DATETIME DEFAULT CURRENT_TIMESTAMP',
                'valid_to'                => 'DATETIME DEFAULT NULL',
                'pref'                    => 'VARCHAR(255) DEFAULT NULL',
                'content'                 => 'LONGTEXT NULL DEFAULT NULL',
            ],

            'context_snapshots' => [
                'id'                      => 'INT AUTO_INCREMENT PRIMARY KEY',
                'reality_id'              => 'INT NOT NULL',
                'summary_text'            => 'TEXT NOT NULL',
                'covered_from_message_id' => 'INT DEFAULT NULL',
                'covered_to_message_id'   => 'INT DEFAULT NULL',
                'token_estimate'          => 'INT DEFAULT 0',
                'version'                 => 'INT DEFAULT 1',
                'created_at'              => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'                    => 'VARCHAR(255) DEFAULT NULL',
                'content'                 => 'LONGTEXT NULL DEFAULT NULL',
            ],

            'messages' => [
                'id'             => 'INT AUTO_INCREMENT PRIMARY KEY',
                'reality_id'     => 'INT NOT NULL',
                'role'           => "ENUM('user','assistant','system') NOT NULL",
                'content'        => 'TEXT NOT NULL',
                'token_estimate' => 'INT DEFAULT 0',
                'created_at'     => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
                'pref'           => 'VARCHAR(255) DEFAULT NULL',
                'status'         => 'VARCHAR(255)',
            ],

        ];
    }
}

<?php
declare(strict_types=1);

require_once 'bootstrap.php';

/**
 * 2. Define Route Aliases
 * Maps the URL slug to the [ControllerName, MethodName]
 */
$aliases = [
    'upload'               => ['Upload', 'index'],
];

// 3. Parse the URI (CLI-aware fallback)
$requestUri = $_SERVER['REQUEST_URI'] ?? '/';
$uriPath = parse_url($requestUri, PHP_URL_PATH) ?? '/';

// Filter empty segments so root '/' results in an empty array
$parts = array_values(array_filter(explode('/', trim($uriPath, '/'))));

// 4. Strip prefixes (/php/ or /api/)
if (isset($parts[0]) && ($parts[0] === 'php' || $parts[0] === 'api')) {
    array_shift($parts);
}

// 5. Resolve the Route & Parameters
$slug = $parts[0] ?? 'home';
$params = [];

if (isset($aliases[$slug])) {
    [$controllerBase, $methodName] = $aliases[$slug];
    // If URI is /php/job-status/3, '3' becomes the first parameter
    $params = array_slice($parts, 1);
} else {
    $controllerBase = ucfirst($slug);
    $methodName     = $parts[1] ?? 'index';
    $params         = array_slice($parts, 2);
}
//TODO: Enable URL parameters

$className = "App\\Controllers\\{$controllerBase}Controller";

// 6. Execution
if (class_exists($className)) {
    // Instantiate the controller
    $controller = new $className();
    
    if (method_exists($controller, $methodName)) {
        
        // Spread the parameters into the method
        // e.g., FileController->status('3')
        $controller->{$methodName}(...$params);

    } else {
        header("Content-Type: application/json", true, 404);
        echo json_encode(["error" => "Method '$methodName' not found in $className"]);
    }
} else {
    header("Content-Type: application/json", true, 404);
    echo json_encode(["error" => "Controller '$className' not found"]);
}

<?php
declare(strict_types=1);

/**
 * SHARPISHLY BOOTSTRAP
 * Encapsulated initialization for Web UI and Migrations.
 */

define('PROJECT_ROOT', dirname(__DIR__, 3));

/**
 * 1. Environment Loader
 */
function initializeEnvironment(string $root): void {
    $path = $root . '/env.php';
    
    if (!file_exists($path)) {
        // We log a critical error because the app cannot function without this grounding.
        error_log("Bootstrap Error: env.php not found at $path");
        return;
    }

    // Since env.php uses define(), requiring it makes 
    // the constants globally available immediately.
    require_once $path;
}

/**
 * 2. PSR-4 Autoloader
 */
function initializeAutoloader(string $baseDir): void {
    spl_autoload_register(function ($class) use ($baseDir) {
        $prefix = 'App\\';
        $len = strlen($prefix);
        if (strncmp($prefix, $class, $len) !== 0) return;

        $relativeClass = substr($class, $len);
        $file = $baseDir . str_replace('\\', '/', $relativeClass) . '.php';

        if (file_exists($file)) {
            require_once $file;
        }
    });
}


/**
 * Load environment constants and return as a configuration array.
 */
function get_env(): array {
    $file = PROJECT_ROOT . "/env.php";

    if (!file_exists($file)) {
        // We throw an exception here because the app cannot function without this grounding.
        throw new \Exception("Configuration Error: 'env.php' not found at " . $file);
    }

    require_once $file;

    // Return the constants as an array to keep service constructors clean
    return [
        'db_name' => defined('DB_NAME') ? DB_NAME : null,
        'db_user' => defined('DB_USER') ? DB_USER : null,
        'db_pass' => defined('DB_PASS') ? DB_PASS : null,
        'db_host' => defined('DB_HOST') ? DB_HOST : '127.0.0.1',
        'app_dev' => defined('APP_DEV') ? APP_DEV : 'production',
    ];
}

/**
 * 3. Database & Logger Factory
 */
function initializeServices(): void {
    // Instantiate Logger first so it can be used by other services
}
/**
 * 3.1 Gatekeeper will be renamed GateKeeper after testing
 */
function Gatekeeper(){

}

/**
 * EXECUTION PHASE
 */

set_exception_handler(function ($e) {
    $msg = "Bootstrap Fatal: " . $e->getMessage();
    
    // Check for global instance before falling back to system log
    if (isset($GLOBALS['logger'])) {
        $GLOBALS['logger']->error($msg);
    } else {
        error_log($msg);
    }

    if (!headers_sent()) {
        header('Content-Type: application/json');
    }
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'Bootstrap Error: ' . $e->getMessage(),
        'trace'   => $e->getFile() . ' on line ' . $e->getLine()
    ]);
    exit;
});

initializeEnvironment(PROJECT_ROOT);
initializeAutoloader(__DIR__ . '/');
initializeServices();

     ```
4. **Python / AI Service Layer (`app/python/`):** FastAPI + Uvicorn backend handling local Qwen models (`qwen2.5:0.5b`) and Model Context Protocol (MCP) servers (calculator, gmail). Configured with explicit CORS middleware (`allow_credentials=False`, strict origins).

```python

#!/usr/bin/env python3
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from app.core.app import App

if __name__ == "__main__":
    router = App()
    router.dispatch()

#!/usr/bin/env python3
"""
Sharpishly Python MCP Client Dispatcher CLI
"""
import sys
import os
import asyncio

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from controllers.mcp_client_controller import McpClientController

async def main():
    scriptRoute = sys.argv[1] if len(sys.argv) > 1 else "/py/calculator/mcp"
    userPrompt = sys.argv[2] if len(sys.argv) > 2 else "Calculate (45 * 12) / 3"

    controller = McpClientController()
    response = await controller.handleRequest(scriptRoute, userPrompt)

    if response.get("status") == 200:
        data = response.get("data", {})
        if data.get("type") == "tool_call":
            for call in data.get("tool_calls", []):
                print(f"[*] Tool Executed: {call['tool']} ({call['args']}) -> {call['output']}")
        print(f"\nQwen Answer: {data.get('answer')}")
    else:
        print(f"[!] Error: {response.get('error')}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())


import asyncio
import json
from core.model import Model


class McpToolModel(Model):
    def __init__(self):
        super().__init__()

    def load_tools(self) -> list:
        return [
            {
                "name": "calculator",
                "description": "Evaluates safe mathematical and arithmetic expressions.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "expression": {"type": "string"}
                    },
                    "required": ["expression"]
                },
                "handler": "_run_calculator_tool"
            },
            {
                "name": "stock_quote",
                "description": "Retrieves real-time stock quote and market data for a given ticker symbol.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "ticker": {"type": "string"}
                    },
                    "required": ["ticker"]
                },
                "handler": "_run_stock_quote_tool"
            },
            # {
            #     "name": "gmail",
            #     "description": "Searches, reads, drafts, and manages emails and contacts.",
            #     "inputSchema": {
            #         "type": "object",
            #         "properties": {
            #             "action": {
            #                 "type": "string",
            #                 "enum": ["search", "read", "draft", "manage", "contacts_search", "contacts_list"]
            #             },
            #             "query": {"type": "string"}
            #         },
            #         "required": ["action"]
            #     },
            #     "handler": "_run_gmail_tool"
            # },
            {
                "name": "gmail",
                "description": "Searches, reads, sends, drafts, and manages emails and contacts.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": [
                                "search",
                                "list",
                                "read",
                                "send",
                                "draft",
                                "manage",
                                "contacts_search",
                                "contacts_list"
                            ]
                        },
                        "query": {"type": "string"},
                        "recipient": {"type": "string", "description": "Email address for send action"},
                        "subject": {"type": "string", "description": "Subject line for send action"},
                        "message": {"type": "string", "description": "Message body for send action"},
                        "account": {"type": "string", "description": "Optional account name for send action"}
                    },
                    "required": ["action"]
                },
                "handler": "_run_gmail_tool"
            },

            {
                "name": "filesystem_read",
                "description": "Reads files and lists directory contents within permitted workspaces.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string"}
                    },
                    "required": ["path"]
                },
                "handler": "_run_filesystem_read_tool"
            },
            {
                "name": "code_executor",
                "description": "Executes sandboxed code snippets and scripts safely.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "language": {"type": "string"},
                        "code": {"type": "string"}
                    },
                    "required": ["language", "code"]
                },
                "handler": "_run_code_executor_tool"
            },
            {
                "name": "database_query",
                "description": "Executes parameterized read-only SQL queries against connected databases.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string"}
                    },
                    "required": ["query"]
                },
                "handler": "_run_database_query_tool"
            },
            {
                "name": "weather_forecast",
                "description": "Retrieves current weather conditions and forecasts for a specified location.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "location": {"type": "string"}
                    },
                    "required": ["location"]
                },
                "handler": "_run_weather_forecast_tool"
            },
            {
                "name": "web_scraper",
                "description": "Fetches and extracts structured text or metadata from permitted web pages.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string"}
                    },
                    "required": ["url"]
                },
                "handler": "_run_web_scraper_tool"
            },
            {
                "name": "json_formatter",
                "description": "Validates, formats, and minifies JSON payloads.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "data": {"type": "string"}
                    },
                    "required": ["data"]
                },
                "handler": "_run_json_formatter_tool"
            },
            {
                "name": "markdown_renderer",
                "description": "Converts Markdown text into clean HTML output.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "markdown": {"type": "string"}
                    },
                    "required": ["markdown"]
                },
                "handler": "_run_markdown_renderer_tool"
            },
            {
                "name": "git_status",
                "description": "Inspects local git repository status, branch info, and staged changes.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string"}
                    }
                },
                "handler": "_run_git_status_tool"
            },
            {
                "name": "system_diagnostics",
                "description": "Reports system resource usage, disk space, memory, and uptime.",
                "inputSchema": {
                    "type": "object",
                    "properties": {}
                },
                "handler": "_run_system_diagnostics_tool"
            },
            {
                "name": "uuid_generator",
                "description": "Generates cryptographic UUIDs (v4/v7) for unique identification.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "version": {"type": "integer", "default": 4}
                    }
                },
                "handler": "_run_uuid_generator_tool"
            },
            {
                "name": "hash_generator",
                "description": "Computes cryptographic hashes (SHA-256, MD5) for strings or data.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "algorithm": {"type": "string", "default": "sha256"},
                        "data": {"type": "string"}
                    },
                    "required": ["data"]
                },
                "handler": "_run_hash_generator_tool"
            },
            {
                "name": "unit_converter",
                "description": "Converts measurements across metric, imperial, and data units.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "value": {"type": "number"},
                        "from_unit": {"type": "string"},
                        "to_unit": {"type": "string"}
                    },
                    "required": ["value", "from_unit", "to_unit"]
                },
                "handler": "_run_unit_converter_tool"
            },
            {
                "name": "text_summarizer",
                "description": "Summarizes long blocks of text into concise key takeaways.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "text": {"type": "string"}
                    },
                    "required": ["text"]
                },
                "handler": "_run_text_summarizer_tool"
            },
            {
                "name": "qr_generator",
                "description": "Generates QR code text matrices or data URIs.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "data": {"type": "string"}
                    },
                    "required": ["data"]
                },
                "handler": "_run_qr_generator_tool"
            },
            {
                "name": "dns_lookup",
                "description": "Performs DNS resolution and record lookups for domains.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "domain": {"type": "string"}
                    },
                    "required": ["domain"]
                },
                "handler": "_run_dns_lookup_tool"
            },
            {
                "name": "http_client",
                "description": "Executes safe outbound HTTP GET/POST requests for API testing.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string"},
                        "method": {"type": "string", "default": "GET"}
                    },
                    "required": ["url"]
                },
                "handler": "_run_http_client_tool"
            },
            {
                "name": "password_generator",
                "description": "Generates secure, randomized passwords matching policy requirements.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "length": {"type": "integer", "default": 16}
                    }
                },
                "handler": "_run_password_generator_tool"
            },
            {
                "name": "github",
                "description": "Interacts with GitHub repositories, issues, search, and metadata via GitHub MCP/CLI.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": ["repo_info", "search_repos", "issues_list", "file_read"]
                        },
                        "query": {"type": "string"}
                    },
                    "required": ["action", "query"]
                },
                "handler": "_run_github_tool"
            },
            {
                "name": "slack",
                "description": "Sends messages or lists public channels via Slack API/CLI.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["post_message", "list_channels"]},
                        "query": {"type": "string", "description": "Channel name or message payload."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_slack_tool"
            },
            {
                "name": "notion",
                "description": "Searches or reads pages in Notion workspaces.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["search_pages", "page_content"]},
                        "query": {"type": "string", "description": "Search term or page ID."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_notion_tool"
            },
            {
                "name": "firebase",
                "description": "Queries Firestore documents or inspects Firebase Auth user records.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["firestore_get", "auth_lookup"]},
                        "query": {"type": "string", "description": "Collection/document path or user email/UID."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_firebase_tool"
            },
            {
                "name": "sentry",
                "description": "Lists recent error issues or retrieves issue details from Sentry.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {"type": "string", "enum": ["issues_list", "issue_details"]},
                        "query": {"type": "string", "description": "Project slug or issue ID."}
                    },
                    "required": ["action", "query"],
                    "additionalProperties": False
                },
                "handler": "_run_sentry_tool"
            },
            {
                "name": "qwen",
                "description": "Interacts with local Qwen models running via Ollama/API on the network.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "prompt": {"type": "string"},
                        "model": {"type": "string", "default": "qwen2.5:0.5b"}
                    },
                    "required": ["prompt"]
                },
                "handler": "_run_qenl"
            },
            {
                "name": "himalaya",
                "description": "Manages email accounts, folders, envelopes, messages (CRUD, flags, move/copy, reply/forward), attachments, and triage via Himalaya CLI.",
                "inputSchema": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": [
                                "list", "search", "read", "send", "draft", "reply", "forward",
                                "move", "copy", "flags", "delete",
                                "accounts", "folders", "folder_create", "folder_delete", "folder_expunge",
                                "attachments", "sender_digest", "export_snapshot", "exec"
                            ]
                        },
                        "account": {"type": "string"},
                        "folder": {"type": "string"},
                        "query": {"type": "string"},
                        "page": {"type": "integer", "default": 1},
                        "page_size": {"type": "integer", "default": 20},
                        "json": {"type": "boolean", "default": False},
                        "message_id": {"type": "string"},
                        "message_ids": {"type": "array", "items": {"type": "string"}},
                        "recipient": {"type": "string"},
                        "cc": {"type": "string"},
                        "bcc": {"type": "string"},
                        "subject": {"type": "string"},
                        "body": {"type": "string"},
                        "message": {"type": "string"},
                        "all": {"type": "boolean", "default": False},
                        "target_folder": {"type": "string"},
                        "folder_name": {"type": "string"},
                        "flags": {"type": "array", "items": {"type": "string"}},
                        "mode": {"type": "string", "enum": ["add", "remove", "set"], "default": "add"},
                        "raw": {"type": "boolean", "default": False},
                        "headers": {"type": "boolean", "default": False},
                        "output_path": {"type": "string"},
                        "args": {"type": "array", "items": {"type": "string"}}
                    },
                    "required": ["action"]
                },
                "handler": "_run_himalaya_tool"
            }


            
        ]

    async def call_qwen(self, prompt: str, model: str = "qwen2.5:0.5b") -> dict:
        if len(prompt) > 2048:
            raise ValueError("Prompt string too long.")

        payload = {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "stream": False
        }

        cmd = [
            "curl", "-s", "-X", "POST", "http://192.168.0.90:8081/api/chat",
            "-H", "Content-Type: application/json",
            "-d", json.dumps(payload)
        ]

        process = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
        try:
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=30)
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            raise ValueError("Qwen service CLI timed out.")

        if process.returncode != 0:
            raise ValueError(stderr.decode("utf-8", errors="replace").strip() or f"Command exited with {process.returncode}.")

        output = stdout.decode("utf-8", errors="replace").strip()
        try:
            parsed_output = json.loads(output)
        except json.JSONDecodeError:
            parsed_output = {"raw_output": output}

        return {
            "status": "success",
            "model": model,
            "response": parsed_output
        }

    def load_resources(self) -> list:
        return [
            {
                "uri": "resource://contacts/addressbook",
                "name": "Hotmail Contacts Address Book",
                "description": "Local JSON fixture containing contact details.",
                "mimeType": "application/json"
            },
            {
                "uri": "resource://system/config",
                "name": "System Configuration",
                "description": "Core system configuration settings and environment defaults.",
                "mimeType": "application/json"
            },
            {
                "uri": "resource://docs/api_spec",
                "name": "API Specification",
                "description": "OpenAPI and system technical specification guidelines.",
                "mimeType": "text/markdown"
            },
            {
                "uri": "resource://logs/recent",
                "name": "Recent Logs",
                "description": "Recent application logs and error diagnostics.",
                "mimeType": "text/plain"
            },
            {
                "uri": "resource://templates/email",
                "name": "Email Templates",
                "description": "Standardized email templates and boilerplate structures.",
                "mimeType": "text/plain"
            }
        ]

    def load_prompts(self) -> list:
        return [
            {
                "name": "summarize_email",
                "description": "Summarizes recent emails or contact threads.",
                "arguments": [
                    {
                        "name": "query",
                        "description": "Search query or contact name",
                        "required": True
                    }
                ]
            },
            {
                "name": "code_review",
                "description": "Analyzes submitted code snippets for adherence to MVC, DRY, and security standards.",
                "arguments": [
                    {
                        "name": "code",
                        "description": "Source code snippet to review",
                        "required": True
                    }
                ]
            },
            {
                "name": "debug_assistant",
                "description": "Helps troubleshoot stack traces, network errors, and upstream failures.",
                "arguments": [
                    {
                        "name": "error_log",
                        "description": "Error trace or log output",
                        "required": True
                    }
                ]
            }
        ]

    def get_tool(self, name: str) -> dict | None:
        return next((t for t in self.load_tools() if t["name"] == name), None)

    def get_resource(self, uri: str) -> dict | None:
        return next((r for r in self.load_resources() if r["uri"] == uri), None)

    def get_prompt(self, name: str) -> dict | None:
        return next((p for p in self.load_prompts() if p["name"] == name), None)

import asyncio
import json
import os
from pathlib import Path
import ast
import operator
from core.controller import Controller
from models.mcp_tool_model import McpToolModel
from models.mcp_cyber_security import CyberSecurityModel
from models.mcp_qwen_model import McpQwenModel
from models.mcp_gmail_model import McpGmailModel
from models.himalaya_model import HimalayaModel
from models.mcp_hcm_model import HcmToolModel


_ALLOWED_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}


_ALLOWED_UNARYOPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


def safe_eval(expression: str):
    def _eval(node):
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return node.value
        if isinstance(node, ast.BinOp) and type(node.op) in _ALLOWED_BINOPS:
            return _ALLOWED_BINOPS[type(node.op)](_eval(node.left), _eval(node.right))
        if isinstance(node, ast.UnaryOp) and type(node.op) in _ALLOWED_UNARYOPS:
            return _ALLOWED_UNARYOPS[type(node.op)](_eval(node.operand))
        raise ValueError("Unsupported expression")

    tree = ast.parse(expression, mode="eval")
    return _eval(tree)


class McpClientController(Controller):

    def __init__(self):
        super().__init__()
        # CyberSecurityModel extends McpToolModel, so it returns every existing
        # tool plus the new "cyber_security" tool from load_tools().
        self.model = CyberSecurityModel()
        # Dedicated reference used by the cyber_security handler below.
        self.cyber_model = self.model
        self.qwen_model = McpQwenModel()
        self.gmail_model = McpGmailModel()
        self.himalaya_model = HimalayaModel()
        self.tools = {t["name"]: t for t in self.model.load_tools()}


        # In McpClientController.__init__():
        # self.cyber_model = CyberSecurityModel()
        self.hcm_model = HcmToolModel()
        self.tools = {
            **{t["name"]: t for t in self.model.load_tools()},
            **{t["name"]: t for t in self.hcm_model.load_tools()},
        }

        # Delegator method on McpClientController:
        async def _run_hcm_tool(self, args: dict) -> dict:
            return await self.hcm_model._run_hcm_tool(args)


    def list_tools(self) -> list:
        """Reusable discovery method for available tools."""
        return [{"name": t["name"], "description": t.get("description", "")} for t in self.tools.values()]

    async def handle_request(self, payload: dict) -> dict:
        """Main request orchestrator using atomic helper methods."""
        tool_name = payload.get("tool")
        raw_args = payload.get("args", {})

        tool_def = self._find_tool(tool_name)
        if not tool_def:
            return self._error_response("TOOL_NOT_FOUND", f"Tool '{tool_name}' not found.")

        args = self._normalize_args(raw_args)
        return await self._dispatch_handler(tool_def, args)

    def _find_tool(self, name: str) -> dict | None:
        """Reusable lookup helper."""
        return self.tools.get(name)

    async def _dispatch_handler(self, tool_def: dict, args: dict) -> dict:
        """Reusable execution and exception-handling helper supporting async handlers."""
        handler_name = tool_def.get("handler")
        handler = getattr(self, handler_name, None)

        if not callable(handler):
            return self._error_response("HANDLER_NOT_CALLABLE", f"Handler '{handler_name}' is not callable.")

        try:
            result = await handler(args) if asyncio.iscoroutinefunction(handler) else handler(args)
            return {"status": "success", "tool": tool_def["name"], "output": result}
        except Exception as e:
            import traceback
            tb = traceback.format_exc()

            log_dir = Path("storage/logs")
            log_dir.mkdir(parents=True, exist_ok=True)

            log_path = log_dir / "mcp_error.log"
            with open(log_path, "a", encoding="utf-8") as f:
                f.write(f"--- [ERROR] Tool: {tool_def['name']} | Args: {args} ---\n{tb}\n")

            return self._error_response("EXECUTION_ERROR", f"{str(e)} (Logged to storage/logs/mcp_error.log)")

    def _error_response(self, code: str, message: str) -> dict:
        """Reusable structured error response formatter."""
        return {
            "status": "error",
            "error": {
                "code": code,
                "message": message
            }
        }

    @staticmethod
    def _normalize_args(raw_args) -> dict:
        if isinstance(raw_args, str):
            raw_args = raw_args.strip()
            if raw_args.startswith("{"):
                try:
                    parsed = json.loads(raw_args)
                    if isinstance(parsed, dict):
                        return parsed.get("args", parsed)
                except json.JSONDecodeError:
                    return {"query": raw_args}
            return {"query": raw_args}

        if isinstance(raw_args, dict):
            nested = raw_args.get("args")
            if isinstance(nested, str):
                try:
                    parsed = json.loads(nested)
                    if isinstance(parsed, dict):
                        return {**raw_args, **parsed}
                except json.JSONDecodeError:
                    pass
            return raw_args

        return {}

    # --- Tool Handlers ---

    async def _run_calculator_tool(self, args: dict) -> dict:
        safe_args = args or {}
        expression = str(safe_args.get("expression", "0"))
        if len(expression) > 128:
            raise ValueError("Expression too long.")
        val = safe_eval(expression)
        return {"result": val}

    async def _run_qenl(self, arguments: dict) -> dict:
        safe_arguments = arguments or {}
        prompt = str(
            safe_arguments.get("prompt")
            or safe_arguments.get("query")
            or ""
        ).strip()

        email_args = self.gmail_model.try_parse_email_send(prompt)
        if email_args:
            return await self.gmail_model._run_gmail_tool(email_args)

        return await self.qwen_model._run_qenl(safe_arguments)

    async def _run_stock_quote_tool(self, args: dict) -> dict:
        safe_args = args or {}
        ticker = str(safe_args.get("ticker", "AAPL")).upper().strip()
        return {
            "ticker": ticker,
            "price": 189.50,
            "currency": "USD",
            "change": 2.10,
            "change_percent": 1.12,
            "as_of": "2026-11-04T14:28:00Z"
        }

    async def _run_gmail_tool(self, args: dict) -> dict:
        safe_args = dict(args or {})
        action = str(safe_args.get("action", "list")).strip().lower()

        if action == "send":
            return await self._send_gmail_message(safe_args)

        return await self.gmail_model._run_gmail_tool(safe_args)

    async def _send_gmail_message(self, args: dict) -> dict:
        recipient = str(args.get("recipient", "")).strip()
        subject = str(args.get("subject", "")).strip()
        body = str(args.get("message", ""))

        sender = os.environ.get("HIMALAYA_FROM_ADDRESS", "").strip()

        if not sender:
            raise ValueError(
                "HIMALAYA_FROM_ADDRESS is not configured; set it to your Gmail address."
            )

        if not recipient or "@" not in recipient or "." not in recipient.split("@")[-1]:
            raise ValueError("A valid recipient email address is required.")

        if not subject:
            raise ValueError("A subject is required.")

        raw_message = (
            f"From: {sender}\r\n"
            f"To: {recipient}\r\n"
            f"Subject: {subject}\r\n"
            "\r\n"
            f"{body}\r\n"
        ).encode("utf-8")

        output = await self.himalaya_model._run_cli(
            ["message", "send"],
            input_bytes=raw_message,
            timeout=30,
        )

        return {
            "action": "send",
            "sender": sender,
            "recipient": recipient,
            "subject": subject,
            "output": output,
        }

    async def _run_github_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "repo_info")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if len(query) > 256:
            raise ValueError("Query string too long.")

        try:
            if action == "repo_info":
                cmd = ["gh", "repo", "view", query, "--json", "name,description,stargazerCount,url,owner"]
                output = await self._run_cli_secure(cmd)
                return {"action": action, "query": query, "result": json.loads(output) if output.startswith("{") else output}
            elif action == "search_repos":
                cmd = ["gh", "search", "repos", query, "--limit", "5", "--json", "fullName,description,url,stargazersCount"]
                output = await self._run_cli_secure(cmd)
                return {"action": action, "query": query, "result": json.loads(output) if output.startswith("[") else output}
            elif action == "issues_list":
                cmd = ["gh", "issue", "list", "-R", query, "--limit", "5", "--json", "number,title,state,url"]
                output = await self._run_cli_secure(cmd)
                return {"action": action, "query": query, "result": json.loads(output) if output.startswith("[") else output}
            else:
                return {"action": action, "query": query, "status": "success", "note": f"GitHub action '{action}' executed."}
        except Exception as e:
            return {
                "action": action,
                "query": query,
                "status": "simulated",
                "repository": query or "sharpishly/sharpishly",
                "description": "Zero-dependency web application framework and AI agent platform.",
                "url": f"https://github.com/{query or 'sharpishly/sharpishly'}",
                "note": f"Connected via GitHub MCP client bridge (Fallback: {str(e)})"
            }

    async def _run_slack_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"post_message", "list_channels"}:
            raise ValueError(f"Unsupported Slack action: {action!r}")
        if not query or len(query) > 512:
            raise ValueError("Query must be between 1 and 512 characters.")

        cmd = ["curl", "-s", "-X", "POST", "https://slack.com/api/chat.postMessage",
               "-H", f"Authorization: Bearer {os.environ.get('SLACK_BOT_TOKEN', '')}",
               "-H", "Content-Type: application/json",
               "-d", json.dumps({"channel": "general", "text": query})]

        output = await self._run_cli_secure(cmd, timeout=10)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("{") else output}

    async def _run_notion_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"search_pages", "page_content"}:
            raise ValueError(f"Unsupported Notion action: {action!r}")
        if not query or len(query) > 256:
            raise ValueError("Query must be between 1 and 256 characters.")

        cmd = ["curl", "-s", "-X", "POST", "https://api.notion.com/v1/search",
               "-H", f"Authorization: Bearer {os.environ.get('NOTION_API_KEY', '')}",
               "-H", "Notion-Version: 2022-06-28",
               "-H", "Content-Type: application/json",
               "-d", json.dumps({"query": query})]

        output = await self._run_cli_secure(cmd, timeout=10)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("{") else output}

    async def _run_firebase_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"firestore_get", "auth_lookup"}:
            raise ValueError(f"Unsupported Firebase action: {action!r}")
        if not query or len(query) > 256:
            raise ValueError("Query must be between 1 and 256 characters.")

        cmd = ["firebase", "firestore:get", query, "--json"]
        output = await self._run_cli_secure(cmd, timeout=15)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("{") else output}

    async def _run_sentry_tool(self, args: dict) -> dict:
        safe_args = args or {}
        action = str(safe_args.get("action", "")).strip().lower()
        query = str(safe_args.get("query", "")).strip()

        if action not in {"issues_list", "issue_details"}:
            raise ValueError(f"Unsupported Sentry action: {action!r}")
        if not query or len(query) > 512:
            raise ValueError("Query must be between 1 and 512 characters.")

        cmd = ["sentry-cli", "issues", "list", "--project", query, "--format", "json"]
        output = await self._run_cli_secure(cmd, timeout=15)
        return {"action": action, "query": query, "status": "success", "result": json.loads(output) if output.startswith("[") else output}

    async def _run_cli_secure(self, cmd: list[str], timeout: int = 15) -> str:
        process = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE
        )
        try:
            stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=timeout)
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            raise ValueError("External service CLI timed out.")

        if process.returncode != 0:
            raise ValueError(stderr.decode("utf-8", errors="replace").strip() or f"Command exited with {process.returncode}.")

        return stdout.decode("utf-8", errors="replace").strip()

    async def _run_himalaya_tool(self, args: dict) -> dict:
        return await self.himalaya_model._run_himalaya_tool(args)

    async def _run_cyber_security_tool(self, args: dict) -> dict:
        """
        Handler for the "cyber_security" tool.

        Delegates to CyberSecurityModel, which validates the input and runs one
        of the defensive actions (password_strength, url_risk, hash_text,
        security_headers). Any ValueError it raises is caught by
        _dispatch_handler and returned as a structured EXECUTION_ERROR.
        """
        return await self.cyber_model._run_cyber_security_tool(args)


```


```javascript

const app = {
    currentPage: 'home',
    dom: {},
    data: {},
    baseUrl: 'http://sharpishly2.test/php/',

    url(endpoint) {
        const cleanEndpoint = String(endpoint).replace(/^\/+/, '');
        const fullUrl = `${this.baseUrl}${cleanEndpoint}`;
        this.dBug('URL', fullUrl);
        return fullUrl;
    },

    setDom(key, val) {
        this.dom[key] = val;
    },

    getDom(page) {
        return this.dom[page];
    },

    setPage(page) {
        this.currentPage = page;
        console.log({ currentPage: page });
    },

    init() {
        void this.getPage('home');
        this.gotoPage();
    },

    async getPage(page) {
        this.setPage(page);
        const container = this.el('app');
        if (!container) return;

        try {
            const template = `/views/pages/${encodeURIComponent(page)}.html`;
            this.dBug('Template', template);
            const res = await fetch(template);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            container.innerHTML = await res.text();
            this.setDom(page, this.el(page));
            this.navigation();
        } catch (error) {
            console.error(`Failed to load page: ${page}`, error);
        }
    },

    gotoPage() {
        document.addEventListener('click', (event) => {
            const target = event.target.closest('[data-page]');
            if (!target) return;
            event.preventDefault();
            const page = target.getAttribute('data-page');
            if (page) void this.getPage(page);
        });
    },

    async request(url, options = {}) {
        try {
            const res = await fetch(url, options);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error(`Failed request to URL: ${url}`, error);
            return null;
        }
    },

    el(id) {
        return document.getElementById(id);
    },

    get(endpoint) {
        return this.request(this.url(endpoint));
    },

    async post(endpoint, data) {
        const targetUrl = this.url(endpoint);
        try {
            const res = await fetch(targetUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            return await res.json();
        } catch (error) {
            console.error(`Failed to post to URL: ${endpoint}`, error);
            return { success: false, error: error.message };
        }
    },

    item(tag, className = '', text = '') {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text) el.textContent = text;
        return el;
    },

    dBug(key, val) {
        console.log({ key, value: val });
    },

    loadingSpinner(label = 'Thinking…') {
        const wrapper = this.item('div', 'loading-spinner-wrapper');
        wrapper.style.display = 'inline-flex';
        wrapper.style.alignItems = 'center';
        wrapper.style.gap = '0.5rem';
        wrapper.style.fontFamily = 'var(--font-mono)';
        wrapper.style.fontSize = '0.85rem';
        wrapper.style.color = 'var(--accent-cyan)';

        const spinnerSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        spinnerSvg.setAttribute('width', '16');
        spinnerSvg.setAttribute('height', '16');
        spinnerSvg.setAttribute('viewBox', '0 0 24 24');
        spinnerSvg.setAttribute('fill', 'none');
        spinnerSvg.setAttribute('stroke', 'currentColor');
        spinnerSvg.setAttribute('stroke-width', '2');
        spinnerSvg.style.animation = 'spin 1s linear infinite';

        spinnerSvg.innerHTML = `
            <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
            <path d="M12 2 a10 10 0 0 1 10 10" stroke="currentColor"></path>
        `;

        const textSpan = this.item('span', 'spinner-label', label);
        wrapper.appendChild(spinnerSvg);
        wrapper.appendChild(textSpan);

        return wrapper;
    }
};
app.routes = function() {
    console.log({'routes': this.currentPage});
};

app.navigation = function() {

const pages = {
        home: () => HomeController.init(),
        ai: () => AiController.index(),
        articles: () => ArticlesController.index(),
        agent: () => AgentController.index(),
        chat: () => ChatController.index(),
        phd: () => PhdController.init(),
        jobs: () =>JobApplyController.index(),
        audio: () =>AudioController.index(),
        hcm: () =>HcmController.index()
    };

    for (const page in pages) {
        if (this.currentPage === page && typeof pages[page] === 'function') {
            pages[page]();
            break;
        }
    }

};

const RenderController = {
    prefs: [
        { value: '', label: '-- Select Pref --', badge: 'No Pref' },
        { value: 'phd', label: 'PhD', badge: 'PhD' },
        { value: 'php', label: 'PHP', badge: 'PHP' },
        { value: 'portfolio', label: 'PORTFOLIO', badge: 'PORTFOLIO' },
        { value: 'vacancies', label: 'VACANCIES', badge: 'VACANCIES' }
    ],

    async index(page, url) {
        app.dBug('RenderController', 'index() start', { page, url });
        const container = app.getDom(page);
        if (!container) {
            app.dBug('RenderController', 'index() container not found', page);
            return;
        }

        const existing = container.querySelector('.' + page + '-records');
        if (existing) existing.remove();

        const wrapper = app.item('div', page + '-records');
        container.appendChild(wrapper);

        const spinner = app.loadingSpinner('Loading records...');
        wrapper.appendChild(spinner);

        const result = await app.get(url);
        wrapper.innerHTML = '';

        const records = result?.records || result?.data || [];
        app.dBug('RenderController', 'index() records fetched', { count: records.length, url });

        if (records.length === 0) {
            this.renderEmpty(wrapper);
        } else {
            this.renderRecords(wrapper, records);
        }
    },

    renderEmpty(container) {
        app.dBug('RenderController', 'renderEmpty()');
        this.menu(container);
        container.appendChild(app.item('p', 'text-muted', 'No records found.'));
    },

    formatPref(pref) {
        const key = String(pref ?? '').trim().toLowerCase();
        const found = this.prefs.find(item => item.value === key);
        return found ? found.badge : (key ? key.toUpperCase() : 'No Pref');
    },

    createPref(selectedValue = '', select = app.el('pref')) {
        if (!select) {
            console.warn('RenderController.createPref: pref select element not found.');
            return;
        }

        const target = String(selectedValue ?? '').trim().toLowerCase();
        select.innerHTML = '';

        this.prefs.forEach(item => {
            const option = app.item('option', 'render-form-input render-option', item.label);
            option.value = item.value;
            option.selected = item.value === target;
            select.appendChild(option);
        });

        select.value = target;
    },

    createValueElement(record) {
        const text = String(record.description || JSON.stringify(record)).trim();
        const label = String(record.link || text).trim();
        const isUrl = /^https?:\/\/\S+$/i.test(text);

        if (isUrl) {
            const link = app.item('a', 'metric-value', label);
            link.href = text;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            return link;
        }

        return app.item('span', 'metric-value', text);
    },

    renderRecords(container, records) {
        app.dBug('RenderController', 'renderRecords()', { count: records.length });
        this.createForm(container);
        this.menu(container);

        records.forEach((record, index) => {
            const metricItem = app.item('div', 'metric-item');

            const labelSpan = app.item('span', 'metric-label', 'Edit');
            labelSpan.setAttribute('style', 'cursor:pointer');
            labelSpan.onclick = () => {
                app.dBug('RenderController', 'labelSpan clicked', { index, id: record?.id });
                this.editRecords?.(record);
            };

            const prefSpan = app.item('span', 'metric-pref', this.formatPref(record?.pref));
            const valueEl = this.createValueElement(record);

            metricItem.appendChild(labelSpan);
            metricItem.appendChild(prefSpan);
            metricItem.appendChild(valueEl);

            container.appendChild(metricItem);
        });
    },

    createForm(container) {
        const form = app.item('div', 'render-form');

        const fields = [
            { label: 'Title', type: 'input', inputType: 'text', name: 'title', placeholder: 'Enter todo title...' },
            { label: 'Description', type: 'textarea', name: 'description', placeholder: 'Enter todo details...' },
            { label: 'Pref', type: 'select', id: 'pref', name: 'pref', placeholder: 'Pref...' }
        ];

        fields.forEach(field => {
            const group = app.item('div', 'render-form-group');
            group.appendChild(app.item('label', 'render-form-label', field.label));

            let input;
            if (field.type === 'select') {
                input = app.item('select', 'render-form-input render-select');
            } else if (field.type === 'textarea') {
                input = app.item('textarea', 'render-form-input render-textarea');
                input.rows = 3;
            } else {
                input = app.item('input', 'render-form-input');
                input.type = field.inputType || 'text';
            }

            if (field.id) input.id = field.id;
            input.name = field.name;
            input.placeholder = field.placeholder;
            group.appendChild(input);
            form.appendChild(group);
        });

        const submitBtn = app.item('button', 'render-submit-btn', 'Save Record');
        submitBtn.type = 'button';
        submitBtn.onclick = () => this.create();
        form.appendChild(submitBtn);

        container.appendChild(form);
        this.createPref('', form.querySelector('[name="pref"]'));
        return container;
    },

    menu(container) {
        const menuBar = app.item('div', 'render-menu-bar');

        const menuItems = [
            { title: 'Update', action: () => this.update() },
            { title: 'Delete', action: () => this.delete() },
            { title: 'Previous', action: () => this.previous() },
            { title: 'Next', action: () => this.next() }
        ];

        menuItems.forEach(item => {
            const btn = app.item('button', 'render-menu-btn', item.title);
            btn.type = 'button';
            btn.onclick = item.action;
            menuBar.appendChild(btn);
        });

        container.appendChild(menuBar);
        return container;
    },

    async create() {
        app.dBug('RenderController', 'create()');

        const form = document.querySelector('.render-form');
        if (!form) return;

        const submitBtn = form.querySelector('.render-submit-btn');
        const payload = {
            title: form.querySelector('[name="title"]')?.value.trim() || '',
            description: form.querySelector('[name="description"]')?.value.trim() || '',
            pref: form.querySelector('[name="pref"]')?.value.trim() || ''
        };

        if (!payload.title) {
            alert('Please enter a title.');
            return;
        }

        if (submitBtn) submitBtn.disabled = true;
        const spinner = app.loadingSpinner('Saving...');
        form.appendChild(spinner);

        try {
            const result = await app.post('todo/create', payload);
            if (result?.success) {
                await this.read();
            } else {
                alert(result?.error || 'Unable to save record.');
            }
        } catch (error) {
            console.error(error);
            alert('Unable to save record.');
        } finally {
            if (spinner.isConnected) spinner.remove();
            if (submitBtn?.isConnected) submitBtn.disabled = false;
        }
    },

    async read() {
        app.dBug('RenderController', 'read()');

        const container = app.getDom('home');
        if (container) {
            container.innerHTML = '';
            await this.index('home', 'todo/read');
        }
    },

    async update() { app.dBug('RenderController', 'update()'); },
    async delete() { app.dBug('RenderController', 'delete()'); },
    async previous() { app.dBug('RenderController', 'previous()'); },
    async next() { app.dBug('RenderController', 'next()'); }
};
const HomeController = Object.assign(Object.create(RenderController), {
    init() {
        this.records();
    },

    async records() {
        this._clearEditState();
        await this.index('home', 'todo/read');
    },

    async update() {
        return this._submitUpdate(this._ensureForm());
    },

    editRecords(record) {
        if (!record?.id) return;

        const form = this._ensureForm();
        if (!form) return;

        this.editingId = record.id;
        this._populateForm(form, record);
        this._setSubmitAction(form, 'Update Record', () => this._submitUpdate(form));
        this._ensureCancelButton(form);
    },

    async _submitUpdate(form) {
        if (!this.editingId) {
            alert('Please select a record to update first.');
            return;
        }
        if (!form) return;
        
        const payload = this._readFormPayload(form, { id: this.editingId });
                app.dBug('_submitUpdate()',{payload:payload});

        if (!payload.title) {
            alert('Title is required.');
            return;
        }

        const btn = form.querySelector('.render-submit-btn');
        if (btn) btn.disabled = true;

        const spinner = app.loadingSpinner('Updating...');
        form.appendChild(spinner);

        try {
            const res = await app.post('todo/update', payload);
            app.dBug('todo/update', { res });
            if (res?.success) {
                await this.records();
            } else {
                alert(res?.error || 'Unable to update record.');
            }
        } catch (error) {
            console.error(error);
            alert('Unable to update record.');
        } finally {
            if (spinner.isConnected) spinner.remove();
            if (btn?.isConnected) btn.disabled = false;
        }
    },

    _ensureForm() {
        const wrapper = app.getDom('home')?.querySelector('.home-records');
        if (!wrapper) return null;
        return wrapper.querySelector('.render-form') || this.createForm(wrapper).querySelector('.render-form');
    },

    _populateForm(form, record) {
        const title = form.querySelector('[name="title"]');
        const description = form.querySelector('[name="description"]');
        const pref = form.querySelector('[name="pref"]');

        if (title) title.value = record.title ?? '';
        if (description) description.value = record.description ?? '';
        // if (pref) this.createOption(pref, record.pref ?? '');
        if (pref) this.createPref(record.pref ?? '', pref);
        title?.focus();
    },

    _readFormPayload(form, extra = {}) {
        return {
            ...extra,
            title: form.querySelector('[name="title"]')?.value.trim() || '',
            description: form.querySelector('[name="description"]')?.value.trim() || '',
            pref: form.querySelector('[name="pref"]')?.value.trim() || ''
        };
    },

    _setSubmitAction(form, label, handler) {
        const btn = form.querySelector('.render-submit-btn');
        if (!btn) return;
        btn.textContent = label;
        btn.onclick = handler;
    },

    _ensureCancelButton(form) {
        let cancel = form.querySelector('.render-cancel-btn');
        if (!cancel) {
            cancel = app.item('button', 'render-cancel-btn', 'Cancel');
            cancel.type = 'button';
            form.querySelector('.render-submit-btn')?.after(cancel);
        }
        cancel.onclick = () => this.records();
    },

    _clearEditState() {
        this.editingId = null;
    }
});
const AiConfig = {
  apiBaseUrl: "http://sharpishly2.test/py"
};

const AiController = {
  toolsEndpoint: `${AiConfig.apiBaseUrl}/mcp/tools`,
  executeEndpoint: `${AiConfig.apiBaseUrl}/mcp/execute`,

  index() {
    app.dBug('toolsEndpoint', this.toolsEndpoint);
    app.dBug('executeEndpoint', this.executeEndpoint);
    const form = app.el('ai-prompt-form');
    const input = app.el('ai-prompt-input');
    if (!form || form.dataset.initialized) return;

    form.dataset.initialized = 'true';
    this.bindEvents(form, input);
    this.getModel();
    this.loadToolsDropdown();

    // Load historical messages on startup
    this.loadChatHistory();
  },

  async loadChatHistory(realityId = 1) {
    try {
      const data = await app.get(`chat/history?reality_id=${realityId}`);
      if (data && data.success && Array.isArray(data.records)) {
        const stream = app.el('ai-chat-stream');
        if (stream) stream.innerHTML = ''; // Clear stream before rendering history

        data.records.forEach((record) => {
          const role = record.role === 'user' ? 'user' : 'assistant';
          this.appendMessage(role, app.item('p', '', record.content));
        });

        this.scrollToBottom();
      }
    } catch (error) {
      console.error('Failed to load chat history:', error);
    }
  },

  bindEvents(form, input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handlePromptSubmit(input);
    });

    if (!input) return;

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
    });
  },

  async loadToolsDropdown() {
    const select = app.el('tool-select');
    if (!select) return;

    try {
      const response = await fetch(this.toolsEndpoint);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data.tools) || data.tools.length === 0) {
        throw new Error('No MCP tools available.');
      }

      select.innerHTML = '';

      data.tools.forEach((tool) => {
        const option = app.item('option', '', `${tool.name} — ${tool.description}`);
        option.value = tool.name;
        select.appendChild(option);
      });
    } catch (error) {
      console.error('Failed to load MCP tools:', error);

      select.innerHTML = '';
      const fallback = app.item('option', '', 'MCP tools unavailable');
      fallback.value = '';
      fallback.disabled = true;
      fallback.selected = true;
      select.appendChild(fallback);
    }
  },

  async handlePromptSubmit(input) {
    const prompt = input.value.trim();
    const toolSelect = app.el('tool-select');
    const tool = toolSelect?.value;

    if (!prompt) return;

    // Save the user prompt using ContextController
    if (typeof ContextController !== 'undefined' && ContextController.saveUserPrompt) {
      ContextController.saveUserPrompt(prompt);
    }

    this.appendUserMessage(prompt);
    input.value = '';
    input.style.height = 'auto';

    this.setBusyState(true);
    const loadingMessage = this.appendLoadingMessage();

    if (!loadingMessage) {
      this.setBusyState(false);
      return;
    }

    try {
      if (!tool) {
        throw new Error('No MCP tool is available.');
      }

      const result = await this.executeTool(tool, prompt);
      this.renderAssistantResponse(loadingMessage, tool, prompt, result);
    } catch (error) {
      this.renderError(loadingMessage, error.message);
    } finally {
      this.setBusyState(false);
      this.scrollToBottom();
    }
  },

  async executeTool(tool, prompt) {
    let args = {};
    const cleanPrompt = prompt.trim();

    if (tool === 'himalaya') {
      if (cleanPrompt.startsWith('{') && cleanPrompt.endsWith('}')) {
        try {
          const parsed = JSON.parse(cleanPrompt);
          args = parsed.args || parsed;
        } catch (e) {
          args = { action: 'list', folder: 'INBOX', json: false };
        }
      } else if (/^list(\s+inbox)?$/i.test(cleanPrompt) || cleanPrompt === '') {
        args = { action: 'list', folder: 'INBOX', json: false };
      } else if (/^read\s+/i.test(cleanPrompt)) {
        args = { action: 'read', message_id: cleanPrompt.replace(/^read\s+/i, '').trim() };
      } else if (/^folders?$/i.test(cleanPrompt)) {
        args = { action: 'folders' };
      } else if (/^accounts?$/i.test(cleanPrompt)) {
        args = { action: 'accounts' };
      } else {
        args = { action: 'search', query: cleanPrompt, json: false };
      }
    } else if (tool === 'gmail') {
      if (cleanPrompt.startsWith('{') && cleanPrompt.endsWith('}')) {
        try {
          const parsed = JSON.parse(cleanPrompt);
          args = parsed.args || parsed;
        } catch (e) {
          args = { action: 'list', query: cleanPrompt };
        }
      } else if (cleanPrompt.toLowerCase().startsWith('read ')) {
        args = { action: 'read', query: cleanPrompt.substring(5).trim() };
      } else if (cleanPrompt.toLowerCase() === 'list' || cleanPrompt === '') {
        args = { action: 'list', query: '' };
      } else {
        args = { action: 'search', query: cleanPrompt };
      }
    } else if (tool === 'calculator') {
      args = { expression: prompt };
    } else if (tool === 'stock_quote') {
      args = { ticker: prompt.toUpperCase() };
    } else {
      args = { query: prompt };
    }

    const response = await fetch(this.executeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, args })
    });

    const result = await response.json();
    if (!response.ok || result.status !== 'success') {
      throw new Error(result.error?.message || result.message || 'Tool execution failed.');
    }

    return result.output;
  },

  renderAssistantResponse(messageEl, tool, prompt, output) {
    const content = messageEl.querySelector('.message-content');
    if (!content) return;
    content.innerHTML = '';

    content.appendChild(app.item('div', 'tool-call-badge', `⚡ Executed [${tool}]`));

    if ((tool === 'gmail' || tool === 'himalaya') && output && typeof output === 'object') {
      const textBlock = output.raw_output ?? output.content ?? output.output;
      if (typeof textBlock === 'string') {
        content.appendChild(app.item('pre', 'himalaya-output', textBlock));
        return;
      }
    }

    content.appendChild(app.item('pre', 'tool-output', this.formatToolOutput(tool, output)));
  },

  renderError(messageEl, errorMessage) {
    const content = messageEl.querySelector('.message-content');
    if (!content) return;
    content.innerHTML = '';
    content.appendChild(app.item('p', 'chat-error', `[Error]: ${errorMessage}`));
  },

  getModel() {
    const badge = app.el('model-badge');
    if (badge) badge.textContent = 'qwen2.5:0.5b';
  },

  appendUserMessage(text) {
    return this.appendMessage('user', app.item('p', '', text));
  },

  appendLoadingMessage() {
    const spinner = app.loadingSpinner('Executing MCP tool…');
    return this.appendMessage('assistant', spinner);
  },

  formatToolOutput(tool, output) {
    if (typeof output !== 'object' || output === null) {
      return String(output);
    }

    if (tool === 'calculator' && output.result !== undefined) {
      return String(output.result);
    }

    if (tool === 'stock_quote' && output.price !== undefined) {
      return `${output.ticker}: ${output.price} ${output.currency ?? ''}`.trim();
    }

    return JSON.stringify(output, null, 2);
  },

  appendMessage(role, childNode) {
    const stream = app.el('ai-chat-stream');
    if (!stream) return null;

    const message = app.item('div', `chat-message ${role}-message`);
    const content = app.item('div', 'message-content');

    content.appendChild(childNode);
    message.append(
      app.item('div', 'avatar', role === 'user' ? 'You' : 'AI'),
      content
    );

    stream.appendChild(message);
    this.scrollToBottom();

    return message;
  },

  setBusyState(isBusy) {
    const sendBtn = app.el('ai-send-btn');
    const input = app.el('ai-prompt-input');

    if (sendBtn) sendBtn.disabled = isBusy;
    if (input) input.disabled = isBusy;
  },

  scrollToBottom() {
    const stream = app.el('ai-chat-stream');
    if (stream) stream.scrollTop = stream.scrollHeight;
  }
};

const ArticlesController = {
    index(){
        app.dBug('Controller','ArticlesController');
        //this.init();
    },
    async init() {
        const container = document.getElementById('articles-records');
        if (!container) return;

        try {
            const res = await fetch(app.get('todo/read'));
            const result = await res.json();
            
            container.textContent = '';
            if (result.status === 'success' && result.records.length > 0) {
                const ul = App.item('ul');
                result.records.forEach(item => {
                    const li = App.item('li');
                    li.textContent = item.title || JSON.stringify(item);
                    ul.appendChild(li);
                });
                container.appendChild(ul);
            } else {
                const p = App.item('p');
                p.textContent = 'No records found.';
                container.appendChild(p);
            }
        } catch (err) {
            console.error('Failed to load articles records:', err);
        }
    }
};

const AgentController = {
    nodes: [],
    running: false,

    index() {
        const root = document.getElementById('agent');
        globalThis.app?.dBug?.('AgentController', 'init()');

        if (!root) {
            return;
        }

        this.bindEvents(root);
    },

    bindEvents(root) {
        const dropzone = root.querySelector('#agent-nodes-dropzone');
        const runButton = root.querySelector('#agent-run-btn');
        const clearButton = root.querySelector('#agent-clear-btn');

        if (!dropzone) {
            return;
        }

        // Re-bind palette items cleanly across SPA view remounts
        root.querySelectorAll('.agent-tool-item').forEach((item) => {
            item.ondragstart = (event) => {
                if (this.running) {
                    event.preventDefault();
                    return;
                }
                event.dataTransfer.setData(
                    'application/json',
                    JSON.stringify({
                        tool: item.dataset.tool,
                        type: item.dataset.type,
                        title: item.textContent.trim()
                    })
                );
            };

            item.onclick = () => {
                if (this.running) return;
                this.addNode({
                    tool: item.dataset.tool,
                    type: item.dataset.type,
                    title: item.textContent.trim()
                });
            };
        });

        dropzone.ondragover = (event) => {
            if (this.running) return;
            event.preventDefault();
            dropzone.classList.add('drag-over');
        };

        dropzone.ondragleave = () => {
            dropzone.classList.remove('drag-over');
        };

        dropzone.ondrop = (event) => {
            if (this.running) return;
            event.preventDefault();
            dropzone.classList.remove('drag-over');

            const raw = event.dataTransfer.getData('application/json')
                || event.dataTransfer.getData('text/plain');

            try {
                this.addNode(JSON.parse(raw));
            } catch (error) {
                console.error('Invalid workflow node data.', error);
            }
        };

        dropzone.onclick = (event) => {
            if (this.running) return;
            const removeButton = event.target.closest('.node-delete');
            if (removeButton) {
                this.removeNode(removeButton.dataset.nodeId);
            }
        };

        dropzone.oninput = (event) => {
            if (this.running) return;
            const input = event.target.closest('.node-query');
            if (input) {
                this.updateQuery(input.dataset.nodeId, input.value);
            }
        };

        if (runButton) {
            runButton.onclick = () => this.runWorkflow();
        }

        if (clearButton) {
            clearButton.onclick = () => this.clearWorkflow();
        }
    },

    addNode(data) {
        if (this.running || !data?.tool) {
            return;
        }

        const root = document.getElementById('agent');
        const dropzone = root?.querySelector('#agent-nodes-dropzone');
        const emptyState = root?.querySelector('#agent-empty-msg');

        if (!dropzone) {
            return;
        }

        if (emptyState) {
            emptyState.hidden = true;
        }

        const nodeId = `node_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const node = {
            id: nodeId,
            tool: data.tool,
            type: data.type ?? 'tool',
            title: data.title ?? data.tool,
            query: ''
        };

        this.nodes.push(node);

        const element = document.createElement('div');
        element.className = 'agent-workflow-node';
        element.id = nodeId;

        const title = document.createElement('span');
        title.className = 'node-title';
        title.textContent = `${node.title} (${node.type})`;

        const removeButton = document.createElement('button');
        removeButton.className = 'node-delete';
        removeButton.type = 'button';
        removeButton.dataset.nodeId = nodeId;
        removeButton.textContent = '×';
        removeButton.setAttribute('aria-label', `Remove ${node.title}`);

        const header = document.createElement('div');
        header.className = 'node-header';
        header.append(title, removeButton);

        const inputId = `query_${nodeId}`;
        const label = document.createElement('label');
        label.htmlFor = inputId;
        label.textContent = 'Service Endpoint / Query';

        const input = document.createElement('input');
        input.id = inputId;
        input.type = 'text';
        input.className = 'node-query';
        input.dataset.nodeId = nodeId;
        input.placeholder = `Enter endpoint for ${node.tool}...`;

        const output = document.createElement('pre');
        output.className = 'node-output-preview';
        output.id = `output_${nodeId}`;
        output.textContent = 'Ready for execution...';

        const body = document.createElement('div');
        body.className = 'node-body';
        body.append(label, input, output);

        element.append(header, body);
        dropzone.appendChild(element);

        this.updateMetrics();
    },

    removeNode(nodeId) {
        if (this.running) return;

        this.nodes = this.nodes.filter((node) => node.id !== nodeId);
        const root = document.getElementById('agent');
        root?.querySelector(`#${nodeId}`)?.remove();

        if (this.nodes.length === 0) {
            const emptyState = root?.querySelector('#agent-empty-msg');
            if (emptyState) {
                emptyState.hidden = false;
            }
        }

        this.updateMetrics();
    },

    updateQuery(nodeId, value) {
        if (this.running) return;
        const node = this.nodes.find((item) => item.id === nodeId);
        if (node) {
            node.query = value;
        }
    },

    clearWorkflow() {
        if (this.running) return;

        this.nodes = [];
        const root = document.getElementById('agent');

        root?.querySelectorAll('.agent-workflow-node').forEach((node) => node.remove());

        const emptyState = root?.querySelector('#agent-empty-msg');
        if (emptyState) {
            emptyState.hidden = false;
        }

        this.updateMetrics();

        const status = root?.querySelector('#agent-status-text');
        const execution = root?.querySelector('#exec-status');

        if (status) status.textContent = 'Ready';
        if (execution) execution.textContent = 'Idle';
    },

    updateMetrics() {
        const root = document.getElementById('agent');
        const count = root?.querySelector('#node-count');
        if (count) {
            count.textContent = String(this.nodes.length);
        }
    },

    async runWorkflow() {
        if (this.running) return;

        if (!this.nodes.length) {
            alert('Add at least one tool node before running the workflow.');
            return;
        }

        const root = document.getElementById('agent');
        const execution = root?.querySelector('#exec-status');
        const status = root?.querySelector('#agent-status-text');
        const runBtn = root?.querySelector('#agent-run-btn');
        const clearBtn = root?.querySelector('#agent-clear-btn');

        this.running = true;
        if (runBtn) runBtn.disabled = true;
        if (clearBtn) clearBtn.disabled = true;

        const nodesSnapshot = this.nodes.map((n) => ({ ...n }));
        let failures = 0;

        if (execution) execution.textContent = 'Running...';
        if (status) status.textContent = `Executing ${nodesSnapshot.length} node(s)...`;

        try {
            for (const node of nodesSnapshot) {
                const output = root?.querySelector(`#output_${node.id}`);

                if (output) {
                    output.textContent = 'Executing...';
                    output.classList.remove('success', 'error');
                }

                try {
                    const endpoint = node.query.trim();
                    if (!endpoint) {
                        throw new Error(`Enter an endpoint for ${node.tool}.`);
                    }

                    const response = await fetch('/php/api/index', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Accept': 'application/json'
                        },
                        body: JSON.stringify({
                            service: node.tool,
                            endpoint,
                            method: 'GET'
                        })
                    });

                    const payload = await response.json();

                    if (!response.ok) {
                        throw new Error(payload?.error ?? `HTTP ${response.status}`);
                    }

                    if (output) {
                        output.textContent = JSON.stringify(payload, null, 2);
                        output.classList.add('success');
                    }
                } catch (error) {
                    failures++;
                    console.error(`Workflow node failed: ${node.tool}`, error);

                    if (output) {
                        output.textContent = `Execution failed: ${error.message}`;
                        output.classList.add('error');
                    }
                }
            }
        } finally {
            this.running = false;
            if (runBtn) runBtn.disabled = false;
            if (clearBtn) clearBtn.disabled = false;

            if (execution) {
                execution.textContent = failures ? 'Completed with errors' : 'Completed';
            }

            if (status) {
                status.textContent = `${nodesSnapshot.length - failures} succeeded; ${failures} failed.`;
            }
        }
    }
};
const ContextController = {
   async saveUserPrompt(prompt, realityId = 1) {
      app.dBug('ContextController: Saving user prompt', prompt);
      
      const response = await app.post('chat/save', { 
          prompt: prompt, 
          reality_id: realityId 
      });
      
      app.dBug('ChatController save response', response);
      return response;
   } 
};
const MultiplePromptsController = Object.assign(Object.create(AiController), {
    defaultTool: 'qwen',

    splitPrompt(prompt) {
        if (!prompt || typeof prompt !== 'string') return [];
        return prompt.split(/\s*(?:&&|;|\r?\n)\s*/).map((s) => s.trim()).filter(Boolean);
    },

    inferTool(segment, fallbackTool = this.defaultTool) {
        const lower = segment.toLowerCase();
        if (/^(?:gmail|email|mail|inbox|read\s+\S+|list)$/i.test(lower) || /@[\w.-]+\.\w+/.test(segment)) return 'gmail';
        if (/^(?:calc|calculator)\b/i.test(lower) || (/^[0-9+\-*/().%\s^]+$/.test(segment.trim()) && /[+\-*/^]/.test(segment))) return 'calculator';
        if (/^(?:stock|quote|ticker)\s+[A-Za-z]{1,5}$/i.test(lower)) return 'stock_quote';
        return fallbackTool;
    },

    async _tools(promptOrInput, fallbackTool = this.defaultTool) {
        const raw = typeof promptOrInput === 'string' ? promptOrInput : (promptOrInput?.value ?? '');
        const segments = this.splitPrompt(raw);
        if (!segments.length) return [];

        return Promise.all(segments.map(async (segment, index) => {
            const tool = this.inferTool(segment, fallbackTool);
            const prompt = segment.replace(/^(?:calc|calculator|stock|quote|ticker)\s*:?\s*/i, '').trim();
            app.dBug('MultiplePromptsController task', { index, tool, prompt });
            try {
                const output = await AiController.executeTool.call(this, tool, prompt);
                return { index, tool, prompt, status: 'fulfilled', output };
            } catch (error) {
                app.dBug('MultiplePromptsController task error', error.message);
                return { index, tool, prompt, status: 'rejected', error: error.message };
            }
        }));
    }
});
const ChatController = Object.assign(Object.create(AiController), {
    defaultTool: 'qwen',
    lastMessageId: null,

    // =====================================================================
    // GENERAL HELPERS
    // =====================================================================

    _resolveUrl(path) {
        return typeof app.url === 'function' ? app.url(path) : path;
    },

    async _withToolFallback(fn) {
        const existing = app.el('tool-select');
        let tempSelect = null;

        if (!existing && this.defaultTool) {
            tempSelect = document.createElement('select');
            tempSelect.id = 'tool-select';
            tempSelect.style.display = 'none';

            const opt = document.createElement('option');
            opt.value = this.defaultTool;
            opt.selected = true;

            tempSelect.appendChild(opt);
            document.body.appendChild(tempSelect);
        }

        try {
            return await fn();
        } finally {
            if (tempSelect) tempSelect.remove();
        }
    },

    _bindSubmit(target, input) {
        if (!target) return;

        target.addEventListener('submit', async (event) => {
            event.preventDefault();

            const prompt = input.value;

            app.dBug('ChatController submit', prompt);

            Object.create(MultiplePromptsController)._tools(
                prompt,
                this.defaultTool
            );

            try {
                await this._withToolFallback(
                    () => this.handlePromptSubmit(input)
                );
            } catch (error) {
                app.dBug('ChatController submit ERROR', error.message);

                this.appendMessage(
                    'assistant',
                    app.item('p', 'chat-error', error.message)
                );
            }
        });
    },

    setSavedMessageId(res) {
        const id = res?.message_id ?? res?.id ?? null;

        if (id) {
            this.lastMessageId = id;
        }

        app.dBug('ChatController lastMessageId', this.lastMessageId);

        return this.lastMessageId;
    },

    async saveResponsePref(
        responseText,
        prompt = '',
        messageId = this.lastMessageId
    ) {
        app.dBug('ChatController saveResponsePref', {
            id: messageId,
            pref: responseText,
            prompt
        });

        if (!messageId) return null;

        try {
            const res = await app.post('chat/update', {
                id: messageId,
                pref: responseText
            });

            app.dBug('ChatController chat/update result', res);

            return res;
        } catch (error) {
            app.dBug(
                'ChatController saveResponsePref ERROR',
                error.message
            );

            return null;
        }
    },

    renderSuccess(messageEl, text) {
        app.dBug('ChatController renderSuccess', text);

        const content = messageEl?.querySelector('.message-content');

        if (!content) return;

        content.replaceChildren(
            app.item('p', 'chat-success', text)
        );
    },

    // =====================================================================
    // ORIGINAL SINGLE-TOOL EXECUTION
    // =====================================================================

    async _executeSingleTool(tool, prompt) {
        app.dBug('ChatController executeTool', {
            tool,
            prompt
        });

        try {
            const output = await AiController.executeTool.call(
                this,
                tool,
                prompt
            );

            const text = this.formatToolOutput(tool, output);
            const targetId = this.lastMessageId || 1;

            await this.saveResponsePref(text, prompt, targetId);
            await this.reply(targetId);

            return output;

        } catch (error) {
            app.dBug(
                'ChatController executeTool fallback',
                error.message
            );

            const label = prompt
                ? `Message saved: "${prompt}"`
                : 'Message saved successfully.';

            const targetId = this.lastMessageId || 1;

            await this.saveResponsePref(
                label,
                prompt,
                targetId
            );

            const lastMessage =
                app.el('ai-chat-stream')?.lastElementChild;

            if (lastMessage) {
                this.renderSuccess(lastMessage, label);
                return null;
            }

            throw error;
        }
    },

    // =====================================================================
    // TOOL CHAIN CONFIGURATION
    // =====================================================================

    chainConfig: {
        listPageSize: 20,

        skipSenders: /no-?reply|do-?not-?reply|mailer-daemon/i,

        requireSendConfirmation: true
    },

    // =====================================================================
    // MCP TRANSPORT ADAPTER
    // =====================================================================

    async _callTool(tool, args) {
        app.dBug('ChatController MCP request', {
            tool,
            args
        });

        const raw = await this._withToolFallback(
            () => AiController.executeTool.call(
                this,
                tool,
                JSON.stringify(args)
            )
        );

        const result = this._unwrap(raw);

        app.dBug('ChatController MCP response', result);

        return result;
    },

    _unwrap(value) {
        let current = value;

        for (let i = 0; i < 4; i++) {

            if (typeof current === 'string') {
                try {
                    current = JSON.parse(current);
                } catch (e) {
                    return current;
                }
            }

            if (
                current &&
                typeof current === 'object' &&
                !Array.isArray(current)
            ) {

                if (
                    current.status === 'error' &&
                    current.error
                ) {
                    throw new Error(
                        current.error.message || 'Tool error'
                    );
                }

                if (
                    'output' in current &&
                    (
                        'status' in current ||
                        'tool' in current
                    )
                ) {
                    current = current.output;
                    continue;
                }

                if (
                    Object.keys(current).length === 1 &&
                    'result' in current
                ) {
                    current = current.result;
                    continue;
                }
            }

            break;
        }

        return current;
    },

    // =====================================================================
    // CHAIN PLANNER
    // =====================================================================

    chainRules: [

        // -------------------------------------------------------------
        // 1. SHOW EMAILS
        // -------------------------------------------------------------

        {
            name: 'show-emails',

            match(p) {
                return /\b(show|list|display|get|check|view)\b/i.test(p)
                    && /\b(my\s+)?(emails?|inbox|mail)\b/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'My emails',

                    steps: [
                        {
                            label: 'Retrieve emails',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepListEmails(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 2. READ EMAIL FROM REED AND REPLY
        // -------------------------------------------------------------

        {
            name: 'read-reed-and-reply',

            match(p) {
                return /\b(read|open|check|find)\b/i.test(p)
                    && /\bfrom\s+Reed\b/i.test(p)
                    && /\b(reply|respond|answer)\b/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'Read Reed’s email and reply',

                    steps: [
                        {
                            label: 'Find Reed’s email',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepFindSender(ctx, 'Reed')
                        },

                        {
                            label: 'Read email',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepReadEmail(ctx)
                        },

                        {
                            label: 'Prepare courteous reply',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepReplyCourteously(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 3. GENERAL EMAIL THANK-YOU
        // -------------------------------------------------------------

        {
            name: 'email-thank-you',

            match(p) {
                return /\b(open|check|read|look at|go through)\b[^.]*\b(e-?mails?|inbox|mail)\b/i.test(p)
                    && /\b(reply|respond|answer)\b[^.]*\bthank/i.test(p);
            },

            plan(p, self) {
                return {
                    title: 'Email workflow',

                    steps: [
                        {
                            label: 'Open inbox',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepOpenInbox(ctx)
                        },

                        {
                            label: 'Send thank-you',
                            stopOnError: true,

                            run: (ctx) =>
                                self._stepSendThankYou(ctx)
                        }
                    ]
                };
            }
        },

        // -------------------------------------------------------------
        // 4. SECURITY CHECKS
        // -------------------------------------------------------------

        {
            name: 'security-checks',

            match(p) {
                const hasCheckVerb =
                    /\b(check|test|analy[sz]e|audit|scan|assess)\b/i.test(p);

                const hasPassword =
                    /\bpassword\b/i.test(p);

                const hasUrlWord =
                    /\b(url|link|website|site)\b/i.test(p);

                return hasCheckVerb && (
                    Boolean(ChatController._extractUrl(p)) ||
                    Boolean(ChatController._extractPassword(p)) ||
                    (hasPassword && hasUrlWord)
                );
            },

            plan(p, self) {
                const wantsPassword =
                    /\bpassword\b/i.test(p);

                const password = wantsPassword
                    ? self._extractPassword(p)
                    : null;

                const url = self._extractUrl(p);

                const steps = [];

                if (password) {
                    steps.push({
                        label: 'Password check',

                        run: () =>
                            self._stepPasswordCheck(password)
                    });
                }

                if (url) {
                    steps.push({
                        label: 'URL check',

                        run: () =>
                            self._stepUrlCheck(url)
                    });
                }

                const missing = [];

                if (wantsPassword && !password) {
                    missing.push(
                        'the password (e.g. password: MyPass123)'
                    );
                }

                if (
                    /\b(url|link|website|site)\b/i.test(p) &&
                    !url
                ) {
                    missing.push(
                        'the URL (e.g. https://example.com)'
                    );
                }

                if (!steps.length) {
                    return {
                        title: 'Security checks',
                        steps: [],

                        message:
                            `Please include ${missing.join(' and ')}.`
                    };
                }

                return {
                    title: 'Security checks',
                    steps,

                    note: missing.length
                        ? `Skipped: please also include ${missing.join(' and ')}.`
                        : ''
                };
            }
        }
    ],

    // =====================================================================
    // PLAN MATCHING
    // =====================================================================

    planChain(prompt) {
        const text = String(prompt || '');

        for (const rule of this.chainRules) {

            if (rule.match(text)) {
                app.dBug(
                    'ChatController chain matched',
                    rule.name
                );

                return rule.plan(text, this);
            }
        }

        return null;
    },

    // =====================================================================
    // VALUE EXTRACTION
    // =====================================================================

    _extractUrl(text) {
        const direct = String(text).match(
            /\bhttps?:\/\/[^\s"'<>]+|\bwww\.[^\s"'<>]+/i
        );

        const labelled = String(text).match(
            /\b(?:url|link|website|site)\b\s*(?:is\s*|:\s*|=\s*)?(?:this\s+)?(\S+\.\S+)/i
        );

        const found = direct
            ? direct[0]
            : (labelled ? labelled[1] : null);

        return found
            ? found.replace(/[),.;!?]+$/, '')
            : null;
    },

    _extractPassword(text) {
        const m = String(text).match(
            /\bpassword\b\s*(?:strength\s*)?(?:is\s*|:\s*|=\s*)?(?:this\s+|my\s+|the\s+)?("[^"]+"|'[^']+'|\S+)/i
        );

        if (!m) return null;

        const token = m[1].replace(/^["']|["']$/g, '');

        const stop =
            /^(and|or|then|also|check|strength|url|link|this|that|is|for|please|too|as|well|with|again|\?|\.)$/i;

        return stop.test(token) ? null : token;
    },

    // =====================================================================
    // SECURITY TOOL STEPS
    // =====================================================================

    async _stepPasswordCheck(password) {
        const r = await this._callTool('cyber_security', {
            action: 'password_strength',
            value: password
        });

        const findings = Array.isArray(r?.findings)
            ? r.findings.slice(0, 3).join(' ')
            : '';

        return (
            `rated ${r?.rating ?? 'unknown'} ` +
            `(~${r?.estimated_entropy_bits ?? '?'} bits). ${findings}`
        ).trim();
    },

    async _stepUrlCheck(url) {
        const r = await this._callTool('cyber_security', {
            action: 'url_risk',
            value: url
        });

        const reasons = Array.isArray(r?.reasons)
            ? r.reasons.join(' ')
            : '';

        return (
            `${r?.host ?? url} is ` +
            `${r?.risk_level ?? 'unknown'} risk ` +
            `(score ${r?.risk_score ?? '?'}). ${reasons}`
        ).trim();
    },

    // =====================================================================
    // EMAIL TOOL STEPS
    // =====================================================================

    // -------------------------------------------------------------
    // LIST EMAILS
    // -------------------------------------------------------------

    async _stepListEmails(ctx) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        if (!envelopes.length) {
            return 'No emails were returned.';
        }

        ctx.emails = envelopes.map((e) => ({
            raw: e,
            ...this._describeEnvelope(e)
        }));

        return ctx.emails.map((email) => {
            return [
                `ID: ${email.id}`,
                `From: ${email.name || email.address}`,
                `Subject: ${email.subject}`
            ].join(' | ');
        }).join('\n');
    },

    // -------------------------------------------------------------
    // OPEN INBOX
    // -------------------------------------------------------------

    async _stepOpenInbox(ctx) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        const candidate = envelopes
            .map((e) => ({
                raw: e,
                ...this._describeEnvelope(e)
            }))
            .find((e) =>
                e.id &&
                e.address &&
                !this.chainConfig.skipSenders.test(e.address)
            );

        if (!candidate) {
            throw new Error(
                'No replyable email found in the latest messages.'
            );
        }

        ctx.email = candidate;

        return (
            `Latest email is from ` +
            `${candidate.name || candidate.address} - ` +
            `"${candidate.subject}"`
        );
    },

    // -------------------------------------------------------------
    // FIND EMAIL FROM A SPECIFIC SENDER
    // -------------------------------------------------------------

    async _stepFindSender(ctx, senderName) {
        const out = await this._callTool('himalaya', {
            action: 'list',
            page: 1,
            page_size: this.chainConfig.listPageSize,
            json: true
        });

        const envelopes = this._findEnvelopes(out);

        const matches = envelopes
            .map((e) => ({
                raw: e,
                ...this._describeEnvelope(e)
            }))
            .filter((e) => {
                if (
                    !e.id ||
                    !e.address ||
                    this.chainConfig.skipSenders.test(e.address)
                ) {
                    return false;
                }

                return (
                    e.name.toLowerCase().includes(senderName.toLowerCase()) ||
                    e.address.toLowerCase().includes(senderName.toLowerCase())
                );
            });

        if (!matches.length) {
            throw new Error(
                `No email from ${senderName} found in the messages returned.`
            );
        }

        if (matches.length > 1) {
            ctx.emailMatches = matches;

            throw new Error(
                `Found ${matches.length} emails from ${senderName}. ` +
                `Please identify the email by its subject or ID before replying.`
            );
        }

        ctx.email = matches[0];

        return (
            `Found "${ctx.email.subject}" from ` +
            `${ctx.email.name || ctx.email.address} ` +
            `(ID ${ctx.email.id})`
        );
    },

    // -------------------------------------------------------------
    // READ INDIVIDUAL EMAIL
    // -------------------------------------------------------------

    async _stepReadEmail(ctx) {
        if (!ctx.email?.id) {
            throw new Error('No email selected to read.');
        }

        const out = await this._callTool('himalaya', {
            action: 'read',
            message_id: String(ctx.email.id),
            folder: 'INBOX'
        });

        ctx.emailBody = typeof out === 'string'
            ? out
            : JSON.stringify(out);

        if (!ctx.emailBody) {
            throw new Error(
                `Email ${ctx.email.id} returned no readable content.`
            );
        }

        return `Successfully read email ID ${ctx.email.id}.`;
    },

    // -------------------------------------------------------------
    // COURTEOUS REPLY TO REED
    // -------------------------------------------------------------

    async _stepReplyCourteously(ctx) {
        const email = ctx.email;

        if (!email) {
            throw new Error('No email selected.');
        }

        const subject = /^re:/i.test(email.subject)
            ? email.subject
            : `Re: ${email.subject}`;

        const greeting = email.name
            ? `Hi ${email.name.trim().split(/\s+/)[0]},`
            : 'Hello,';

        const body =
            `${greeting}\n\n` +
            `Thank you for your email. I appreciate you getting in touch. ` +
            `I will review the details and get back to you if anything further is needed.\n\n` +
            `Kind regards`;

        if (this.chainConfig.requireSendConfirmation) {
            const ok = await this.confirmAction(
                `Send this reply?\n\n` +
                `To: ${email.address}\n` +
                `Subject: ${subject}\n\n` +
                `${body}`
            );

            if (!ok) {
                return 'Reply not sent. You cancelled the operation.';
            }
        }

        await this._callTool('himalaya', {
            action: 'send',
            recipient: email.address,
            subject,
            body,
            message: body
        });

        return (
            `Reply sent to ${email.address} ` +
            `("${subject}")`
        );
    },

    // -------------------------------------------------------------
    // GENERAL THANK-YOU REPLY
    // -------------------------------------------------------------

    async _stepSendThankYou(ctx) {
        const email = ctx.email;

        if (!email) {
            throw new Error('No email selected.');
        }

        const subject = /^re:/i.test(email.subject)
            ? email.subject
            : `Re: ${email.subject}`;

        const greeting = email.name
            ? `Hi ${email.name.split(' ')[0]},`
            : 'Hello,';

        const body =
            `${greeting}\n\n` +
            `Thank you for your email. I really appreciate you getting in touch ` +
            `and will follow up if anything further is needed.\n\n` +
            `Kind regards`;

        if (this.chainConfig.requireSendConfirmation) {
            const ok = await this.confirmAction(
                `Send this reply?\n\n` +
                `To: ${email.address}\n` +
                `Subject: ${subject}\n\n` +
                `${body}`
            );

            if (!ok) {
                return (
                    `Reply not sent. Draft prepared for ` +
                    `${email.address}.`
                );
            }
        }

        await this._callTool('himalaya', {
            action: 'send',
            recipient: email.address,
            subject,
            body,
            message: body
        });

        return `Reply sent to ${email.address}.`;
    },

    // =====================================================================
    // EMAIL CONFIRMATION
    // =====================================================================

    confirmAction(message) {
        return Promise.resolve(
            window.confirm(message)
        );
    },

    // =====================================================================
    // EMAIL RESULT HELPERS
    // =====================================================================

    _findEnvelopes(value) {
        const v = this._unwrap(value);

        if (Array.isArray(v)) {
            return v;
        }

        if (v && typeof v === 'object') {
            for (const key of Object.keys(v)) {
                const found = this._findEnvelopes(v[key]);

                if (found.length) {
                    return found;
                }
            }
        }

        return [];
    },

    _describeEnvelope(e) {
        const from = e?.from;

        let name = '';
        let address = '';

        if (from && typeof from === 'object') {
            name = from.name || '';
            address = from.addr || from.address || '';

        } else if (typeof from === 'string') {
            const m = from.match(
                /^(.*?)\s*<([^>]+)>$/
            );

            name = m
                ? m[1].replace(/^"|"$/g, '')
                : '';

            address = m
                ? m[2]
                : from;
        }

        return {
            id: e?.id ?? e?.uid ?? null,
            subject: e?.subject || '(no subject)',
            name,
            address
        };
    },

    // =====================================================================
    // CHAIN RUNNER
    // =====================================================================

    async runChain(plan, prompt) {
        const targetId = this.lastMessageId || 1;

        const lines = [];
        const ctx = { prompt };

        if (plan.message) {
            lines.push(plan.message);
        }

        for (const step of plan.steps) {
            try {
                const result = await step.run(ctx);

                lines.push(
                    `OK  ${step.label}: ${result}`
                );

            } catch (error) {
                app.dBug(
                    'ChatController chain step ERROR',
                    {
                        step: step.label,
                        error: error.message
                    }
                );

                lines.push(
                    `FAILED  ${step.label}: ${error.message}`
                );

                if (step.stopOnError) {
                    lines.push(
                        'Stopped: later steps depend on this one.'
                    );

                    break;
                }
            }
        }

        if (plan.note) {
            lines.push(plan.note);
        }

        const text = [
            plan.title,
            ...lines
        ].join('\n');

        await this.saveResponsePref(
            text,
            prompt,
            targetId
        );

        await this.reply(targetId);

        return text;
    },

    // =====================================================================
    // MAIN TOOL ROUTER
    // =====================================================================

    async executeTool(tool, prompt) {
        app.dBug('ChatController executeTool router', {
            tool,
            prompt
        });

        const plan = tool === 'qwen'
            ? this.planChain(prompt)
            : null;

        if (plan) {
            app.dBug(
                'ChatController executing chain',
                plan.title
            );

            return this.runChain(plan, prompt);
        }

        return this._executeSingleTool(tool, prompt);
    },

    // =====================================================================
    // ASSISTANT RESPONSE RENDERING
    // =====================================================================

    renderAssistantResponse(
        messageEl,
        tool,
        prompt,
        output
    ) {
        if (
            output === null ||
            output === undefined
        ) {
            const label = prompt
                ? `Message saved: "${prompt}"`
                : 'Message saved successfully.';

            this.renderSuccess(messageEl, label);
            return;
        }

        AiController.renderAssistantResponse.call(
            this,
            messageEl,
            tool,
            prompt,
            output
        );
    },

    // =====================================================================
    // CHAT HISTORY
    // =====================================================================

    renderHistory(records) {
        if (
            !Array.isArray(records) ||
            !records.length
        ) {
            return;
        }

        const stream = app.el('ai-chat-stream');

        if (stream) {
            stream.replaceChildren();
        }

        records.forEach((record) => {
            const role = record.role === 'user'
                ? 'user'
                : 'assistant';

            const text = role === 'assistant'
                ? (record.pref ?? record.content ?? '')
                : (record.content ?? record.pref ?? '');

            this.appendMessage(
                role,
                app.item('p', '', text)
            );
        });

        this.scrollToBottom();
    },

    extractSavedResponse(data) {
        app.dBug(
            'ChatController extractSavedResponse data',
            data
        );

        if (!data) return '';

        const records = Array.isArray(data.records)
            ? data.records
            : (data.record ? [data.record] : []);

        if (records.length > 0) {
            const first = records[0];

            app.dBug(
                'ChatController first record',
                first
            );

            const val =
                first.pref ??
                first.content ??
                first.response ??
                first.message ??
                '';

            if (String(val).trim() !== '') {
                return String(val);
            }
        }

        return data.pref ?? data.message ?? '';
    },

    // =====================================================================
    // RELOAD SAVED CHAT RESPONSE
    // =====================================================================

    async reply(id = this.lastMessageId || 1) {
        app.dBug('ChatController.reply()', { id });

        const loadingEl = this.appendLoadingMessage();

        const url = this._resolveUrl(
            `ai/reply/${id}`
        );

        app.dBug(
            'ChatController.reply() url',
            url
        );

        try {
            const raw = await app.request(url);

            const data = typeof raw === 'string'
                ? JSON.parse(raw)
                : raw;

            app.dBug(
                'ChatController.reply() data',
                data
            );

            const savedText =
                this.extractSavedResponse(data) ||
                'No saved AI response found.';

            app.dBug(
                'ChatController.reply() savedText',
                savedText
            );

            const target =
                loadingEl?.querySelector('.message-content');

            if (target) {
                target.replaceChildren(
                    app.item('p', '', savedText)
                );
            } else {
                this.appendMessage(
                    'assistant',
                    app.item('p', '', savedText)
                );
            }

            this.scrollToBottom();

            return savedText;

        } catch (error) {
            app.dBug(
                'ChatController.reply() ERROR',
                error.message
            );

            if (loadingEl) {
                this.renderError(
                    loadingEl,
                    error.message
                );
            } else {
                this.appendMessage(
                    'assistant',
                    app.item(
                        'p',
                        'chat-error',
                        `[Error]: ${error.message}`
                    )
                );
            }

            this.scrollToBottom();

            return null;
        }
    },

    // =====================================================================
    // INITIALIZATION
    // =====================================================================

    index() {
        app.dBug(
            'ChatController',
            'index()'
        );

        const container = app.el('ai');
        const form = app.el('ai-prompt-form');
        const input = app.el('ai-prompt-input');
        const button = app.el('ai-send-btn');

        if (
            !container ||
            !button ||
            !input
        ) {
            return;
        }

        if (form) {
            this._bindSubmit(form, input);

        } else {
            button.addEventListener(
                'click',
                async (event) => {
                    event.preventDefault();

                    try {
                        await this._withToolFallback(
                            () => this.handlePromptSubmit(input)
                        );
                    } catch (error) {
                        app.dBug(
                            'ChatController button ERROR',
                            error.message
                        );

                        this.appendMessage(
                            'assistant',
                            app.item(
                                'p',
                                'chat-error',
                                error.message
                            )
                        );
                    }
                }
            );
        }

        this.getModel();
        this.loadChatHistory();
    }
});
const PhdController = Object.assign(Object.create(RenderController), {
    defaultTool: 'qwen',
    lastMessageId: null,
    currentRecordId: null,
    phdRecords: [],

    init() {
        this.records();
    },

    async records() {
        await this.index('phd', 'phd/index');
    },

    renderRecords(container, records) {
        this.phdRecords = Array.isArray(records) ? records : [];

        RenderController.renderRecords.call(this, container, this.phdRecords);

        const target =
            container.querySelector('[data-phd-link-target]') ||
            container.querySelector('.render-menu-bar') ||
            container;

        target.querySelectorAll('.phd-external-link').forEach((el) => el.remove());

        this.phdRecords.forEach((record) => {
            const linkEl = this.createLink(record);

            if (linkEl) {
                target.appendChild(linkEl);
            }
        });
    },

    getActiveRecord() {
        if (this.currentRecordId !== null && this.currentRecordId !== undefined) {
            return this.phdRecords.find((item) => item?.id === this.currentRecordId) || null;
        }

        return this.phdRecords.find((item) => item?.link) || null;
    },

    createLink(record = null) {
        const source = record || this.getActiveRecord();
        const rawLink = typeof source?.link === 'string' ? source.link.trim() : '';

        if (!rawLink) {
            app.dBug('PhdController', 'createLink() no link present', {
                recordId: source?.id ?? null
            });

            return null;
        }

        let href = null;

        try {
            const parsed = new URL(rawLink);

            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                href = parsed.href;
            }
        } catch {
            href = null;
        }

        if (!href) {
            app.dBug('PhdController', 'createLink() invalid URL format', { rawLink });

            return null;
        }

        const label =
            typeof source?.title === 'string' && source.title.trim()
                ? source.title.trim()
                : href;

        const link =
            typeof app.item === 'function'
                ? app.item('a', 'phd-external-link', label)
                : app.el('a');

        if (!link.textContent) {
            link.textContent = label;
        }

        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        app.dBug('PhdController', 'createLink() created anchor', {
            href,
            label
        });

        return link;
    }
});
const JobApplyController = {
    async index(page = 'jobs', url = 'jobapply/index') {
        app.dBug('JobApplyController', 'index()', { page, url });
        const container = app.getDom(page);
        if (!container) return;

        container.innerHTML = '';
        const wrapper = app.item('div', 'job-apply-wrapper');
        container.appendChild(wrapper);

        this.renderInputForm(wrapper);

        const listEl = app.item('div', 'job-apply-list');
        wrapper.appendChild(listEl);

        const res = await app.get(url);
        const records = res?.records || res?.data || [];
        app.dBug('JobApplyController records', { count: records.length });

        this.renderJobs(listEl, records);
    },

    renderInputForm(container) {
        const form = app.item('div', 'job-apply-form');

        const fields = [
            { tag: 'input', type: 'text', name: 'title', placeholder: 'Role title (e.g. Senior Backend Engineer)' },
            { tag: 'input', type: 'text', name: 'company', placeholder: 'Company name' },
            { tag: 'input', type: 'text', name: 'location', placeholder: 'Location / Hybrid / Remote' },
            { tag: 'input', type: 'url', name: 'apply_url', placeholder: 'https://uk.indeed.com/...' },
            { tag: 'textarea', name: 'cv_summary', rows: 4, placeholder: 'Paste base CV / key skills...' },
            { tag: 'textarea', name: 'job_description', rows: 6, placeholder: 'Paste single Indeed job description...' }
        ];

        fields.forEach((f) => {
            const el = app.item(f.tag, 'job-apply-input');
            el.name = f.name;
            el.placeholder = f.placeholder;
            if (f.type) el.type = f.type;
            if (f.rows) el.rows = f.rows;
            form.appendChild(el);
        });

        const btn = app.item('button', 'job-apply-submit', 'Score & Tailor with Qwen');
        btn.type = 'button';
        btn.onclick = () => this.prepare(form, btn);
        form.appendChild(btn);

        container.appendChild(form);
    },

    formatTrackerRow(job) {
        const date = (job.created_at || new Date().toISOString().slice(0, 10)).slice(0, 10);
        const title = String(job.title || '').replace(/\|/g, '/');
        const company = String(job.company || '').replace(/\|/g, '/');
        const score = job.fit_score ?? 'N/A';
        const url = job.apply_url || '';
        const status = job.status || 'ready_for_review';
        return `| ${date} | ${company} | ${title} | ${score} | ${url} | ${status} |`;
    },

    createApplyLink(applyUrl) {
        const clean = String(applyUrl || '').trim();
        if (/^https?:\/\/\S+$/i.test(clean)) {
            const link = app.item('a', 'job-apply-link', 'Open Indeed Listing (Manual Apply)');
            link.href = clean;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            return link;
        }
        return app.item('span', 'text-muted', 'No valid apply URL');
    },

    renderJobs(container, records) {
        container.replaceChildren();
        if (!records.length) {
            container.appendChild(app.item('p', 'text-muted', 'No tailored job records yet.'));
            return;
        }

        records.forEach((job) => {
            const card = app.item('div', 'job-apply-card');

            const header = app.item('p', 'job-apply-header',
                `${job.title} — ${job.company || 'Company'} (Fit: ${job.fit_score ?? '?'}/100 | ${job.status || 'reviewed'})`
            );
            card.appendChild(header);

            if (job.missing_keywords) {
                card.appendChild(app.item('p', 'job-apply-keywords', `Missing Keywords: ${job.missing_keywords}`));
            }
            if (job.cv_bullets) {
                card.appendChild(app.item('pre', 'job-apply-bullets', job.cv_bullets));
            }
            if (job.cover_letter) {
                card.appendChild(app.item('pre', 'job-apply-letter', job.cover_letter));
            }
            if (job.screening_qa) {
                card.appendChild(app.item('pre', 'job-apply-qa', job.screening_qa));
            }

            card.appendChild(this.createApplyLink(job.apply_url));

            const markAppliedBtn = app.item('button', 'job-apply-mark-btn', 'Mark Manually Applied');
            markAppliedBtn.type = 'button';
            markAppliedBtn.onclick = () => this.markApplied(job.id);
            card.appendChild(markAppliedBtn);

            card.appendChild(app.item('code', 'job-apply-tracker-row', this.formatTrackerRow(job)));

            container.appendChild(card);
        });
    },

    async prepare(form, btn) {
        app.dBug('JobApplyController', 'prepare()');
        const val = (name) => form.querySelector(`[name="${name}"]`)?.value.trim() || '';

        const payload = {
            title: val('title'),
            company: val('company'),
            location: val('location'),
            apply_url: val('apply_url'),
            cv_summary: val('cv_summary'),
            job_description: val('job_description')
        };

        if (!payload.title || !payload.job_description) {
            alert('Please provide a role title and job description.');
            return;
        }

        if (btn) btn.disabled = true;
        try {
            const res = await app.post('jobapply/prepare', payload);
            app.dBug('JobApplyController prepare result', res);
            if (res?.success) {
                await this.index();
            } else {
                alert(res?.error || 'Could not tailor job posting.');
            }
        } catch (err) {
            app.dBug('JobApplyController prepare ERROR', err.message);
            alert('Error preparing job application.');
        } finally {
            if (btn) btn.disabled = false;
        }
    },

    async markApplied(id) {
        app.dBug('JobApplyController', 'markApplied()', { id });
        const res = await app.post('jobapply/status', { id, status: 'applied_manually' });
        if (res?.success) {
            await this.index();
        }
    }
};
const AudioController = {
    pollTimer: null,

    async index(page = 'audio') {
        app.dBug('AudioController', 'index()', { page });
        const container = app.getDom(page);
        if (!container) return;

        let root = container.querySelector('.audio-module');
        if (!root) {
            root = app.item('div', 'audio-module');
            container.appendChild(root);
            this.renderForm(root);
            root.appendChild(app.item('div', 'audio-jobs'));
        }

        await this.refreshJobs();
        this.startPolling();
    },

    renderForm(container) {
        const form = app.item('div', 'audio-form');

        const urlInput = app.item('input', 'audio-input');
        urlInput.type = 'url';
        urlInput.name = 'doc_url';
        urlInput.placeholder = 'https://example.com/document.pdf or article URL...';

        const modeSelect = app.item('select', 'audio-select');
        modeSelect.name = 'mode';
        [
            ['full', 'Full Extracted Text (Piper TTS)'],
            ['summary', 'Summarize with qwen2.5:0.5b then Speak (Piper TTS)']
        ].forEach(([val, label]) => {
            const opt = app.item('option', '', label);
            opt.value = val;
            modeSelect.appendChild(opt);
        });

        const btn = app.item('button', 'audio-btn', 'Queue Audio Conversion');
        btn.type = 'button';
        btn.onclick = () => this.enqueue(urlInput, modeSelect, btn);

        form.appendChild(urlInput);
        form.appendChild(modeSelect);
        form.appendChild(btn);
        container.appendChild(form);
    },

    async enqueue(urlInput, modeSelect, btn) {
        const docUrl = urlInput.value.trim();
        const mode = modeSelect.value || 'full';

        if (!/^https?:\/\/\S+$/i.test(docUrl)) {
            alert('Please enter a valid http:// or https:// document URL.');
            return;
        }

        btn.disabled = true;
        try {
            const res = await app.post('audio/enqueue', { doc_url: docUrl, mode });
            app.dBug('AudioController enqueue', res);
            if (res?.success) {
                urlInput.value = '';
                await this.refreshJobs();
            } else {
                alert(res?.error || 'Failed to queue audio job.');
            }
        } catch (err) {
            app.dBug('AudioController enqueue error', err.message);
            alert('Error queueing audio job.');
        } finally {
            btn.disabled = false;
        }
    },

stopPolling() {
    if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
    }
},

async refreshJobs() {
    const listEl = document.querySelector('#audio .audio-jobs');

    if (!listEl) {
        this.stopPolling();
        return;
    }

    try {
        const res = await app.get('audio/status');
        const jobs = res?.jobs || [];

        listEl.replaceChildren();

        if (!jobs.length) {
            listEl.appendChild(
                app.item('p', 'text-muted', 'No audio jobs yet.')
            );
            return;
        }

        jobs.forEach((job) => {
            const card = app.item('div', 'audio-job-card');
            const info = app.item(
                'span',
                '',
                `[${job.status}] ${job.doc_url} (${job.job_id})`
            );

            card.appendChild(info);

            if (job.status === 'completed' && job.download_url) {
                const link = app.item(
                    'a',
                    'audio-download-link',
                    'Download Audio'
                );

                link.href = job.download_url;
                link.setAttribute('download', `${job.job_id}.wav`);
                card.appendChild(link);
            }

            listEl.appendChild(card);
        });
    } catch (error) {
        app.dBug(
            'AudioController refreshJobs error',
            error.message
        );

        this.stopPolling();
    }
},

startPolling() {
    if (this.pollTimer) {
        return;
    }

    this.pollTimer = setInterval(() => this.refreshJobs(), 4000);
},
};
const HcmController = Object.assign(Object.create(RenderController), {
    presets: {
        'valid-assignment': JSON.stringify({ eventType: 'ASSIGNMENT_TRANSFER', workerId: 'WRK-1001', departmentId: 'DEPT-ENG', effectiveDate: '2027-01-01' }, null, 2),
        'bad-comp': JSON.stringify({ eventType: 'COMPENSATION_CHANGE', workerId: 'WRK-1002', departmentId: 'DEPT-PAY', effectiveDate: '2026-12-10', deltaAmount: -450, currency: '' }, null, 2),
        'csv-absence': 'workerId,departmentId,absenceType,days,effectiveDate\nWRK-1001,DEPT-ENG,Annual Leave,3,2026-12-18\nWRK-1002,DEPT-PAY,Annual Leave,19,2026-12-22'
    },

    rcaScenarios: {
        'inc-comp-01': 'ROOT CAUSE: CMP-502 negative delta (-450) missing ISO-4217 currency.\nFIX: Enforce 3-letter currency & route to POL-COMP-02.',
        'inc-abs-02': 'ROOT CAUSE: Year-end leave spike before POL-LEAVE-04 cutoff.\nFIX: Trigger carryover reminders 30 days early.',
        'inc-idm-03': 'ROOT CAUSE: Mid-cycle transfer effectiveDate misaligned with pay period.\nFIX: Enforce 1st-of-month effectiveDate.'
    },

    index() {
        return this.init();
    },

    async init() {
        if (!app.el('hcm')) return;
        app.data.hcm = app.data.hcm || { records: [], auditLogs: [], departments: {}, lastTriage: null };
        this.bindEvents();
        await this.load();
    },

    async load() {
        const res = await this._withSpinner('hcm-status', 'Loading HCM data...', () => app.get('hcm/index'));
        if (!res?.success) return;
        Object.assign(app.data.hcm, {
            records: res.records || [],
            auditLogs: res.auditLogs || [],
            departments: res.departments || {}
        });
        this.renderAll();
    },

    async _withSpinner(targetId, label, fn) {
        const host = app.el(targetId);
        const spinner = app.loadingSpinner(label);
        if (host) host.replaceChildren(spinner);
        try {
            return await fn();
        } finally {
            if (spinner.isConnected) spinner.remove();
        }
    },

    bindEvents() {
        const root = app.el('hcm');
        if (!root || root.dataset.bound === '1') return;
        root.dataset.bound = '1';

        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-hcm-tab]');
            if (tab) this.switchTab(root, tab.dataset.hcmTab);

            const sample = e.target.closest('[data-hcm-sample]');
            if (sample) this.fillSamplePrompt(sample.dataset.hcmSample);

            const bm = e.target.closest('[data-hcm-bookmark]');
            if (bm) void this.toggleBookmark(bm.dataset.hcmBookmark);
        });

        const preset = app.el('hcm-sync-preset');
        const payload = app.el('hcm-sync-payload');
        if (preset && payload) {
            payload.value = this.presets[preset.value];
            preset.addEventListener('change', () => { payload.value = this.presets[preset.value] || ''; });
        }

        app.el('hcm-sync-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitSync();
        });

        app.el('hcm-triage-form')?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.submitTriage();
        });

        app.el('hcm-save-ticket')?.addEventListener('click', () => void this.saveTriagedTicket());
        app.el('hcm-add-release')?.addEventListener('click', () => void this.createReleaseItem());
        app.el('hcm-cat-search')?.addEventListener('input', () => this.renderCatalog());
        app.el('hcm-cat-domain')?.addEventListener('change', () => this.renderCatalog());
        app.el('hcm-rca-select')?.addEventListener('change', () => this.renderRca());
    },

    switchTab(root, target) {
        root.querySelectorAll('[data-hcm-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.hcmTab === target));
        root.querySelectorAll('[data-hcm-panel]').forEach((p) => p.classList.toggle('is-active', p.dataset.hcmPanel === target));
        if (target === 'diagnostics') this.renderChart();
    },

    fillSamplePrompt(kind) {
        const prompts = {
            carryover: 'Can I carry over 5 annual leave days into Q1 before cutoff?',
            transfer: 'I need a cost-center and line-manager transfer effective next pay cycle.',
            sensitive: 'There is a confidential pay dispute and disputed salary deduction.'
        };
        const input = app.el('hcm-triage-prompt');
        if (input) input.value = prompts[kind] || '';
    },

    async submitSync() {
        const res = await this._withSpinner('hcm-sync-result', 'Validating payload...', () =>
            app.post('hcm/sync', {
                source: app.el('hcm-sync-system')?.value || 'HCM-Sync',
                payload: app.el('hcm-sync-payload')?.value || ''
            })
        );
        if (!res?.success) return;
        app.data.hcm.auditLogs = res.auditLogs || [];
        this.renderAudit();
        this.renderKpis();

        const box = app.el('hcm-sync-result');
        if (!box) return;
        box.replaceChildren(
            app.item('span', `hcm-badge ${res.valid ? 'hcm-badge--ok' : 'hcm-badge--err'}`, res.valid ? 'Validated & Staged' : 'Validation Failed'),
            ...(res.errors?.length ? res.errors : [res.message]).map((m) => app.item('p', '', `• ${m}`))
        );
    },

    async submitTriage() {
        const prompt = app.el('hcm-triage-prompt')?.value.trim();
        if (!prompt) return;

        const res = await this._withSpinner('hcm-triage-result', 'Triaging request...', () =>
            app.post('hcm/triage', {
                workerId: app.el('hcm-triage-worker')?.value || 'WRK-1001',
                prompt
            })
        );
        if (!res?.success || !res.triage) return;
        app.data.hcm.lastTriage = res.triage;

        const box = app.el('hcm-triage-result');
        box?.replaceChildren(
            app.item('span', 'hcm-badge hcm-badge--info', `${res.triage.category} · ${res.triage.citedPolicy}`),
            app.item('p', '', `Routing: ${res.triage.escalation}`),
            app.item('pre', 'hcm-code', JSON.stringify(res.triage.draftPayload, null, 2))
        );
    },

    async saveTriagedTicket() {
        const t = app.data.hcm.lastTriage;
        if (!t) return;
        const res = await app.post('hcm/create', {
            record_code: t.draftPayload.requestId,
            domain: 'absence',
            title: `Triage · ${t.category} (${t.draftPayload.requesterName})`,
            department_id: t.draftPayload.departmentId,
            status: t.escalation.includes('Human') ? 'Escalated' : 'Pending Approval',
            risk_score: t.escalation.includes('Human') ? 4 : 2,
            meta: t.draftPayload
        });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    async createReleaseItem() {
        const title = window.prompt('Quarterly Release Change Title:');
        if (!title?.trim()) return;
        const res = await app.post('hcm/create', {
            record_code: `REL-${Date.now().toString().slice(-5)}`,
            domain: 'release',
            title: title.trim(),
            department_id: 'DEPT-OPS',
            status: 'Conditional',
            risk_score: 3,
            meta: { regressionSuite: 'REG-CUSTOM-01', signOff: 'Pending' }
        });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    async toggleBookmark(code) {
        const res = await app.post('hcm/bookmark', { record_code: code });
        if (res?.success) {
            app.data.hcm.records = res.records;
            this.renderAll();
        }
    },

    renderAll() {
        this.renderKpis();
        this.renderWorkers();
        this.renderAudit();
        this.renderCatalog();
        this.renderRca();
        this.renderChart();
    },

    renderKpis() {
        const wrap = app.el('hcm-kpis');
        if (!wrap) return;
        const { records, auditLogs } = app.data.hcm;
        const items = [
            ['Workers', records.filter((r) => r.domain === 'worker').length],
            ['Release Items', records.filter((r) => r.domain === 'release').length],
            ['Bookmarked', records.filter((r) => Number(r.bookmarked) === 1).length],
            ['Audit Errors', auditLogs.filter((a) => a.status === 'Error').length]
        ];
        wrap.replaceChildren(...items.map(([lbl, val]) => {
            const card = app.item('div', 'hcm-kpi');
            card.append(app.item('span', 'hcm-kpi__lbl', lbl), app.item('span', 'hcm-kpi__val', String(val)));
            return card;
        }));
    },

    renderWorkers() {
        const sel = app.el('hcm-triage-worker');
        if (!sel) return;
        sel.replaceChildren(...app.data.hcm.records
            .filter((r) => r.domain === 'worker')
            .map((w) => Object.assign(app.item('option', '', `${w.record_code} · ${w.title}`), { value: w.record_code }))
        );
    },

    renderAudit() {
        const tbody = app.el('hcm-audit-tbody');
        if (!tbody) return;
        tbody.replaceChildren(...app.data.hcm.auditLogs.map((row) => {
            const tr = document.createElement('tr');
            const badge = app.item('span', `hcm-badge ${row.status === 'Error' ? 'hcm-badge--err' : 'hcm-badge--ok'}`, row.status);
            const tdStatus = document.createElement('td');
            tdStatus.appendChild(badge);
            tr.append(
                app.item('td', '', row.created_at || ''),
                app.item('td', '', row.source),
                app.item('td', '', row.entity),
                tdStatus,
                app.item('td', '', row.message)
            );
            return tr;
        }));
    },

    renderCatalog() {
        const grid = app.el('hcm-catalog-grid');
        if (!grid) return;
        const q = (app.el('hcm-cat-search')?.value || '').toLowerCase();
        const domain = app.el('hcm-cat-domain')?.value || 'all';

        const filtered = app.data.hcm.records.filter((r) =>
            (domain === 'all' || r.domain === domain) &&
            (!q || `${r.record_code} ${r.title} ${r.department_name} ${r.status}`.toLowerCase().includes(q))
        );

        grid.replaceChildren(...filtered.map((rec) => {
            const card = app.item('article', 'hcm-card');
            const btn = app.item('button', 'hcm-btn', Number(rec.bookmarked) ? 'Saved' : 'Bookmark');
            btn.type = 'button';
            btn.dataset.hcmBookmark = rec.record_code;
            card.append(
                app.item('span', 'hcm-badge hcm-badge--info', `${rec.domain.toUpperCase()} · ${rec.record_code}`),
                app.item('h4', '', rec.title),
                app.item('small', '', `${rec.department_name} · ${rec.status} · Risk ${rec.risk_score}/5`),
                btn
            );
            return card;
        }));
    },

    renderRca() {
        const sel = app.el('hcm-rca-select');
        const out = app.el('hcm-rca-detail');
        if (sel && out) out.textContent = this.rcaScenarios[sel.value] || '';
    },

    renderChart() {
        const canvas = app.el('hcm-metrics-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const { departments, records } = app.data.hcm;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        Object.keys(departments).forEach((deptId, idx) => {
            const hc = records.filter((r) => r.domain === 'worker' && r.department_id === deptId).length;
            const days = records
                .filter((r) => r.domain === 'absence' && r.department_id === deptId)
                .reduce((s, r) => s + (Number(r.meta?.days) || 0), 0);

            const x = 40 + idx * 120;
            ctx.fillStyle = '#e5a93c';
            ctx.fillRect(x, 180 - hc * 20, 24, hc * 20);
            ctx.fillStyle = '#58a6ff';
            ctx.fillRect(x + 28, 180 - days * 10, 24, days * 10);
            ctx.fillStyle = '#8b949e';
            ctx.font = '11px monospace';
            ctx.fillText(deptId.replace('DEPT-', ''), x + 4, 200);
        });
    }
});
document.addEventListener('DOMContentLoaded', () => {

    app.init();

    const toggleBtn = document.getElementById('menu-toggle');
    const menu = document.getElementById('nav-menu');

    const setMenuState = (open) => {
        menu?.classList.toggle('show', open);
        toggleBtn?.setAttribute('aria-expanded', String(open));
    };

    toggleBtn?.addEventListener('click', () => {
        setMenuState(!menu.classList.contains('show'));
    });

    // Close menu on nav item selection (SPA navigation friendly)
    menu?.addEventListener('click', (event) => {
        const link = event.target.closest('.nav-link');
        if (link) {
            setMenuState(false);
        }
    });

    // Close menu on Escape key press
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            setMenuState(false);
        }
    });
});
```

## 5. Oracle HCM & AI Module (`OracleController` / `OracleModel`) — Review & Patch Checklist

### Alignment & Safe Utilities
- **Payload Alignment:** Frontend expects `cited_policy`, `escalation`, `draft_payload`, `ai_service`, `recommended`, and `kpis.audit_errors` from the second `OracleModel` version, built with `Object.create(RenderController)`, `app.item()`, and `replaceChildren()`.
- **Confirmed XSS Safety:** `app.item(tag, className, text)` assigns `el.textContent = text`, so rendering server strings inside `<pre>` blocks via `app.item()` is safe from HTML injection.

### Frontend Fixes Required Before Smoke-Testing
- **Missing CSS (`oracle.css`):** Define and load `oracle.css` scoped under `#oracle` so inactive tab panels hide properly:
  ```css
  #oracle .oracle-panel { display: none; }
  #oracle .oracle-panel.is-active { display: block; }
  #oracle .oracle-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  #oracle .oracle-kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: .75rem; }
  ```
- **Unhandled Promise Rejections & Inline Errors:** Wrap async handlers in an `_run(boxId, fn)` helper with `try/catch` to render `.oracle-error` inline when network errors or non-JSON `500` responses occur after `_withSpinner` cleans up; add result boxes to requirements, diagnostics, and releases; replace `alert()` calls with inline `.oracle-error` nodes.
  ```javascript
  async _run(boxId, fn) {
      try { await fn(); }
      catch (err) {
          app.el(boxId)?.replaceChildren(app.item('p', 'oracle-error', err?.message || 'Request failed.'));
      }
  },
  ```
- **Targeted Refreshes & Re-init:** Refresh only the modified list/panel instead of calling `loadAll()` (four-endpoint refetch + `#oracle-status` spinner) on every submit; reset the sync preset textarea on re-initialization (not only on first `bindEvents`); populate module `<select>` options dynamically from `overview.modules` rather than hardcoding; verify `app.get('oracle/reports?domain=...')` preserves query strings through the router.
- **Accessibility:** Add `role="tab"`, `aria-selected`, and explicit `<label>` elements rather than relying solely on placeholders.

### Pending `OracleModel` Patch (Apply Before Smoke-Testing)
- **Upsert:** Deduplicate/upsert existing rows by `id` instead of inserting duplicates (prevents repeated incidents in the diagnostics list).
- **Multi-Shape Worker Lookup & Field Allow-List:** Support looking up workers staged via CSV presets (not only JSON objects) and return an allow-listed subset of worker fields instead of dumping full `assignment_meta`.
- **Audit Severity:** Log RCA runs as `WARN` rather than `ERROR` so `kpis.audit_errors` is not inflated by routine root-cause analysis.
- **Report Domains:** Implement distinct aggregations for `workforce`, `absence`, `payroll`, and `integrations` in `OracleModel` (or remove unused dropdown options).



## 6. Integration & Generator Modules (`Boomi`, `Java`, `Kotlin`, `React`, `Azure`)

Modules in Sharpishly extend the core MVC stack (`BaseController`, `BaseModel`, `app`, `RenderController`) without introducing local Composer, npm, or bundler dependencies. There are two complementary shapes:

* **Direct Control-Plane Modules** (e.g., `Boomi`, `Azure`): Thin PHP controller + server-side API client model + scoped view/CSS/JS SPA controller.


* **Module Generators / Scaffolders** (e.g., `Java`, `Kotlin`, `React`): PHP controller + generator model that emits target-language folders, clients, tests, and matching `<module>.html`, `<module>.css`, and `<module>_controller.js` assets.



### Module Conventions & Guardrails

* **Zero local dependencies:** Native PHP 8.2+ (`declare(strict_types=1)`, `App\Controllers`, `App\Models`), standard `cURL`, and vanilla JS (`app.el`, `app.url`, `app.item`, `replaceChildren`).
* **CSRF & payload hygiene:** State-changing endpoints require `POST` + `application/json`, return explicit HTTP status codes (`400`, `405`, `422`, `500`/`502`), and keep secrets/tokens server-side.
* **Two-step arming UX:** Destructive or billable actions arm on the first click (`Confirm ...`), disarm on input/change, and render results into a `<pre>` output block with `role="status"` announcements.
* **1:1 asset parity:** Every module ships its controller, model, view (`<slug>.html`), stylesheet (`<slug>.css`), and JS controller (`<slug>_controller.js`), and registers its route/page hook in `app.navigation`.


* **DB abstraction rule:** If a module persists state, route SQL/schema work through `ScaffoldModel` and `App\Services\Db` rather than raw queries inside controllers.



### Reference Implementation: Direct Integration Module (`Boomi`)

#### `php/src/Controllers/BoomiController.php`

```php
<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\BoomiModel;
use RuntimeException;

/**
 * Thin HTTP boundary for Boomi integration queries and executions.
 * Delegates all credential handling and transport to BoomiModel.
 */
final class BoomiController extends BaseController
{
    public function processes(): void
    {
        // Read-only listing delegates directly to the model.
        $this->run(fn(BoomiModel $m): array => $m->list('Process'));
    }

    public function atoms(): void
    {
        // Lists available runtime targets (Atoms) for the UI selector.
        $this->run(fn(BoomiModel $m): array => $m->list('Atom'));
    }

    public function execute(): void
    {
        // Reject non-JSON or cross-site form submissions before decoding.
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
            return;
        }

        $body = json_decode((string) file_get_contents('php://input'), true);
        $process = (string) ($body['processId'] ?? '');
        $atom = (string) ($body['atomId'] ?? '');

        if ($process === '' || $atom === '') {
            $this->json(['ok' => false, 'error' => 'processId and atomId are required'], 422);
            return;
        }

        $this->run(fn(BoomiModel $m): array => $m->execute($process, $atom));
    }

    private function run(callable $action): void
    {
        try {
            $data = $action(new BoomiModel());
        } catch (RuntimeException $e) {
            // Surface upstream/config failures as 502 with a uniform envelope.
            $this->json(['ok' => false, 'error' => $e->getMessage()], 502);
            return;
        }

        $this->json(['ok' => true, 'data' => $data]);
    }
}

```

#### `php/src/Models/BoomiModel.php`

```php
<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/**
 * Server-side Boomi Platform REST v1 client.
 * Reads credentials from environment variables so secrets never reach the browser.
 */
final class BoomiModel
{
    private const BASE = 'https://api.boomi.com/api/rest/v1';

    /**
     * Queries the first page of a Boomi object type and normalizes to {id, name}.
     *
     * @return list<array{id: string, name: string}>
     */
    public function list(string $object): array
    {
        $data = $this->post("{$object}/query", ['QueryFilter' => new \stdClass()]);

        return array_map(
            static fn(array $r): array => [
                'id'   => (string) ($r['id'] ?? ''),
                'name' => (string) ($r['name'] ?? ''),
            ],
            $data['result'] ?? []
        );
    }

    /**
     * Triggers an ExecutionRequest for a process on a target runtime (Atom).
     *
     * @return array<string, mixed>
     */
    public function execute(string $processId, string $atomId): array
    {
        return $this->post('ExecutionRequest', [
            '@type'     => 'ExecutionRequest',
            'processId' => $processId,
            'atomId'    => $atomId,
        ]);
    }

    /** @return array<string, mixed> */
    private function post(string $path, array $body): array
    {
        $account = (string) getenv('BOOMI_ACCOUNT_ID');
        $user    = (string) getenv('BOOMI_USERNAME');
        $token   = (string) getenv('BOOMI_API_TOKEN');

        if ($account === '' || $user === '' || $token === '') {
            throw new RuntimeException('Boomi credentials are not configured');
        }

        $ch = curl_init(self::BASE . '/' . rawurlencode($account) . '/' . $path);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => json_encode($body),
            CURLOPT_HTTPHEADER     => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_USERPWD        => "BOOMI_TOKEN.{$user}:{$token}",
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 30,
        ]);

        $raw    = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        $data = is_string($raw) ? json_decode($raw, true) : null;
        if ($status < 200 || $status >= 300 || !is_array($data)) {
            error_log("Boomi {$path} failed with HTTP {$status}: " . (string) $raw);
            throw new RuntimeException("Boomi request failed (HTTP {$status})");
        }

        return $data;
    }
}

```

#### `views/pages/boomi.html`

```html
<section id="boomi">
    <header>
        <h2>Boomi</h2>
        <p>Start an integration process on a runtime. This runs against your real Boomi account.</p>
    </header>
    <form id="boomi-form">
        <label>Process <select id="boomi-process"></select></label>
        <label>Runtime <select id="boomi-atom"></select></label>
        <button type="submit" id="boomi-run">Run process</button>
    </form>
    <!-- Live region announces loading, validation, and execution states. -->
    <p id="boomi-status" role="status"></p>
    <pre id="boomi-output" tabindex="0">No execution requested yet.</pre>
</section>

```

#### `assets/css/boomi.css`

```css
/* Scope all rules under #boomi to avoid leaking styles across SPA views. */
#boomi { max-width: 40rem; margin: 0 auto; padding: 1rem; }
#boomi form, #boomi label { display: flex; flex-direction: column; gap: .4rem; }
#boomi select, #boomi button {
    font: inherit;
    color: inherit;
    background: transparent;
    border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
    border-radius: 3px;
    padding: .45rem .7rem;
}
#boomi option { color: initial; }
#boomi button { cursor: pointer; }
#boomi button:disabled { opacity: .5; cursor: wait; }
#boomi :focus-visible { outline: 2px solid var(--accent-cyan, #0891b2); outline-offset: 2px; }
#boomi pre { overflow: auto; padding: .8rem; border-left: 3px solid var(--accent-cyan, #0891b2); }
#boomi .is-error { color: #dc2626; }

```

#### `assets/js/boomi_controller.js`

```javascript
const BoomiController = {
    armed: false,

    index() {
        const root = app.el('boomi');
        // Guard against duplicate listeners when the SPA view is re-entered.
        if (!root || root.dataset.bound) return;
        root.dataset.bound = '1';

        app.el('boomi-form').addEventListener('change', () => this.disarm());
        app.el('boomi-form').addEventListener('submit', (e) => {
            e.preventDefault();
            void this.execute();
        });

        void this.load('processes', 'boomi-process');
        void this.load('atoms', 'boomi-atom');
    },

    async call(action, body) {
        try {
            const res = await fetch(app.url(`boomi/${action}`), body ? {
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
        if (!res.ok) return this.setStatus(`Could not load ${action}. ${res.error}`, true);

        app.el(selectId).replaceChildren(...res.data.map(({ id, name }) => {
            const option = app.item('option', '', name || id);
            option.value = id;
            return option;
        }));
    },

    async execute() {
        const processId = app.el('boomi-process').value;
        const atomId = app.el('boomi-atom').value;
        if (!processId || !atomId) return this.setStatus('Choose a process and a runtime.', true);

        const button = app.el('boomi-run');
        // First click arms; changing selections calls disarm() above.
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
        app.el('boomi-output').textContent = JSON.stringify(res, null, 2);
    },

    disarm() {
        this.armed = false;
        app.el('boomi-run').textContent = 'Run process';
    },

    setStatus(text, isError = false) {
        const status = app.el('boomi-status');
        status.textContent = text;
        status.classList.toggle('is-error', isError);
    }
};

```

### Reference Implementation: Generator Module Pattern (`Java` / `Kotlin` / `React`)

#### `php/src/Controllers/JavaController.php`

```php
<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Models\JavaModel;
use RuntimeException;

/**
 * HTTP endpoint for scaffolding a target-language module from the Boomi blueprint.
 */
final class JavaController extends BaseController
{
    public function index(): void
    {
        $this->json([
            'ok'      => true,
            'module'  => 'java',
            'actions' => ['generate', 'status'],
        ]);
    }

    public function generate(): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST'
            || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
            $this->json(['ok' => false, 'error' => 'JSON POST required'], 405);
            return;
        }

        $body = json_decode((string) file_get_contents('php://input'), true);
        // Sanitize slug before building paths or class prefixes.
        $module    = preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($body['module'] ?? 'boomi'));
        $package   = (string) ($body['package'] ?? 'com.sharpishly.boomi');
        $targetDir = (string) ($body['targetDir'] ?? sys_get_temp_dir() . '/java_' . strtolower($module ?: 'boomi'));

        if ($module === '' || $package === '') {
            $this->json(['ok' => false, 'error' => 'module and package are required'], 422);
            return;
        }

        try {
            $result = (new JavaModel())->generateModule($module, $package, $targetDir);
        } catch (RuntimeException $e) {
            $this->json(['ok' => false, 'error' => $e->getMessage()], 500);
            return;
        }

        $this->json(['ok' => true, 'data' => $result]);
    }
}

```

#### `php/src/Models/JavaModel.php`

```php
<?php
declare(strict_types=1);

namespace App\Models;

use RuntimeException;

/**
 * Zero-dependency scaffolder that emits folders, controller/model classes,
 * a standalone test harness, and matching HTML/CSS/JS assets for the target.
 */
final class JavaModel
{
    /** @return array{targetDir: string, created: list<string>} */
    public function generateModule(string $module, string $package, string $targetDir): array
    {
        $slug        = strtolower($module);
        $classPrefix = ucfirst($slug);
        $pkgPath     = str_replace('.', '/', $package);

        $dirs = [
            "{$targetDir}/src/main/java/{$pkgPath}/controllers",
            "{$targetDir}/src/main/java/{$pkgPath}/models",
            "{$targetDir}/src/test/java/{$pkgPath}",
            "{$targetDir}/resources/views",
            "{$targetDir}/resources/css",
            "{$targetDir}/resources/js",
        ];

        foreach ($dirs as $dir) {
            if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
                throw new RuntimeException("Failed to create directory: {$dir}");
            }
        }

        // Keep emitted files in 1:1 parity with the source module's responsibilities.
        $files = [
            "{$targetDir}/src/main/java/{$pkgPath}/controllers/{$classPrefix}Controller.java"
                => "package {$package}.controllers;\n\npublic final class {$classPrefix}Controller {}\n",
            "{$targetDir}/src/main/java/{$pkgPath}/models/{$classPrefix}Model.java"
                => "package {$package}.models;\n\npublic final class {$classPrefix}Model {}\n",
            "{$targetDir}/src/test/java/{$pkgPath}/{$classPrefix}ModuleTest.java"
                => "package {$package};\n\npublic final class {$classPrefix}ModuleTest { public static void main(String[] a) {} }\n",
            "{$targetDir}/resources/views/{$slug}.html"
                => "<section id=\"{$slug}\"></section>\n",
            "{$targetDir}/resources/css/{$slug}.css"
                => "#{$slug} { max-width: 40rem; margin: 0 auto; }\n",
            "{$targetDir}/resources/js/{$slug}_controller.js"
                => "const {$classPrefix}Controller = { armed: false, index() {} };\n",
        ];

        $created = [];
        foreach ($files as $path => $content) {
            if (file_put_contents($path, $content) === false) {
                throw new RuntimeException("Failed to write file: {$path}");
            }
            $created[] = $path;
        }

        return ['targetDir' => $targetDir, 'created' => $created];
    }
}

```

### Checklist for Adding a New Module

1. **Backend:** Create `App\Controllers\<Name>Controller` (extending `BaseController`) and `App\Models\<Name>Model` (or `<Name>GeneratorModel` for scaffolding).
2. **Frontend:** Add `views/pages/<slug>.html`, `assets/css/<slug>.css`, and `assets/js/<slug>_controller.js` with two-step arming and `app.item()`/`replaceChildren()`.
3. **Router & SPA Hook:** Register any alias in the front controller if needed, and add `<slug>: () => <Name>Controller.index()` to `app.navigation`.


4. **Config & Docs:** Document required `getenv()` keys and verify no local Composer/npm packages were introduced.
