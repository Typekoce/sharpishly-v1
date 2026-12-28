<?php
declare(strict_types=1);

// Command line only: lets the agent use existing models. Place in app/php/src/cmd/.
if (PHP_SAPI !== 'cli') {
    exit(1);
}
require dirname(__DIR__) . '/bootstrap.php';

$tools = [
    'docker_containers' => fn() => (new App\Models\DockerModel())->containers(),
    'kafka_topics'      => fn() => (new App\Models\KafkaModel())->topics(),
];
$tool = $tools[$argv[1] ?? ''] ?? null;
if ($tool === null) {
    fwrite(STDERR, "Unknown tool\n");
    exit(2);
}
try {
    echo json_encode($tool());
} catch (Throwable $e) {
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}
