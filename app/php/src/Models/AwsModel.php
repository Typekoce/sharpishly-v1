<?php

declare(strict_types=1);

namespace App\Models;

use App\Exceptions\AwsException;
use InvalidArgumentException;
use RuntimeException;

class AwsModel extends BaseModel
{
    public const SERVICE_ACTIONS = [
        'ec2' => [
            'DescribeInstances',
            'RunInstances',
            'StartInstances',
            'StopInstances',
            'TerminateInstances',
            'DescribeRegions',
        ],
        'sms' => [
            'Publish',
            'CreateTopic',
            'ListTopics',
            'Subscribe',
            'GetSMSAttributes',
        ],
        'buckets' => [
            'ListBuckets',
            'CreateBucket',
            'DeleteBucket',
            'PutObject',
            'GetObject',
            'ListObjectsV2',
            'DeleteObject',
            'HeadBucket',
        ],
        'lambda' => [
            'ListFunctions',
            'CreateFunction',
            'GetFunction',
            'Invoke',
            'DeleteFunction',
            'ListEventSourceMappings',
        ],
        'sqs' => [
            'CreateQueue',
            'ListQueues',
            'SendMessage',
            'ReceiveMessage',
            'DeleteMessage',
        ],
        'iam' => [
            'ListUsers',
            'CreateUser',
            'ListRoles',
            'GetCallerIdentity',
        ],
    ];

    private const TERMINATED_TTL_SECONDS = 3600;

    private string $storageDir;
    private string $stateFile;
    private string $lockFile;

    public function __construct()
    {
        parent::__construct();

        $dir = method_exists($this, 'storage')
            ? (string) $this->storage('aws')
            : dirname(__DIR__, 2) . '/storage/aws';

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
        if ($action === 'ReceiveMessage') {
            return false;
        }
        return (bool) preg_match('/^(Describe|List|Get|Head)/', $action);
    }

    public function dispatch(string $service, string $action, array $params): array
    {
        if (!$this->hasService($service)) {
            throw new AwsException('InvalidService', "Unknown service '{$service}'.", 400);
        }
        if (!in_array($action, self::SERVICE_ACTIONS[$service], true)) {
            throw new AwsException('InvalidAction', "Unsupported action '{$action}' for service '{$service}'.", 400);
        }

        $lock = fopen($this->lockFile, 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            if (is_resource($lock)) {
                fclose($lock);
            }
            throw new RuntimeException('Could not acquire state lock.');
        }

        $pendingBucketDirs = [];

        try {
            $state = $this->loadState();
            $stateDirty = false;

            $payload = match ($service) {
                'ec2'     => $this->simulateEc2($action, $params, $state, $stateDirty),
                'sms'     => $this->simulateSms($action, $params, $state, $stateDirty),
                'buckets' => $this->simulateBuckets($action, $params, $state, $stateDirty, $pendingBucketDirs),
                'lambda'  => $this->simulateLambda($action, $params, $state, $stateDirty),
                'sqs'     => $this->simulateSqs($action, $params, $state, $stateDirty),
                'iam'     => $this->simulateIam($action, $params, $state, $stateDirty),
            };

            if ($stateDirty || !$this->isReadOnly($action)) {
                $this->saveState($state);
            }

            foreach ($pendingBucketDirs as $dir) {
                $this->removeDir($dir);
            }

            return $payload;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    // -------------------------------------------------------------------------
    // EC2
    // -------------------------------------------------------------------------
    private function simulateEc2(string $action, array $params, array &$state, bool &$stateDirty): array
    {
        $instances = &$state['ec2']['instances'];
        $now = time();

        return match ($action) {
            'DescribeRegions' => [
                'Regions' => [
                    ['RegionName' => 'eu-west-2', 'Endpoint' => 'ec2.eu-west-2.amazonaws.com'],
                    ['RegionName' => 'us-east-1', 'Endpoint' => 'ec2.us-east-1.amazonaws.com'],
                ],
            ],
            'DescribeInstances' => (function () use (&$instances, &$stateDirty, $now): array {
                $visible = [];
                foreach ($instances as $id => $inst) {
                    $stateName = $inst['State']['Name'] ?? '';
                    if ($stateName === 'terminated') {
                        $termAt = isset($inst['TerminatedAt']) ? strtotime((string) $inst['TerminatedAt']) : false;
                        if ($termAt !== false && ($now - $termAt) >= self::TERMINATED_TTL_SECONDS) {
                            unset($instances[$id]);
                            $stateDirty = true;
                            continue;
                        }
                    }
                    $visible[] = $inst;
                }
                return [[
                    'ReservationId' => 'r-' . substr(md5($this->stateFile), 0, 12),
                    'Instances'     => $visible,
                ]];
            })(),
            'RunInstances' => (function () use ($params, &$instances): array {
                $count = max(1, min(10, (int) ($params['MaxCount'] ?? $params['count'] ?? 1)));
                $type = $this->scalarParam($params, ['InstanceType', 'instance_type'], 't3.micro');
                $ami = $this->scalarParam($params, ['ImageId', 'ami'], 'ami-0abcdef1234567890');
                $created = [];

                for ($i = 0; $i < $count; $i++) {
                    $id = 'i-' . bin2hex(random_bytes(8));
                    $inst = [
                        'InstanceId'   => $id,
                        'ImageId'      => $ami,
                        'InstanceType' => $type,
                        'State'        => ['Code' => 16, 'Name' => 'running'],
                        'LaunchTime'   => gmdate('c'),
                    ];
                    $instances[$id] = $inst;
                    $created[] = $inst;
                }
                return ['Instances' => $created];
            })(),
            'StartInstances'     => $this->transitionEc2($params, $instances, 16, 'running', 'StartingInstances', rejectTerminated: true),
            'StopInstances'      => $this->transitionEc2($params, $instances, 80, 'stopped', 'StoppingInstances', rejectTerminated: true),
            'TerminateInstances' => $this->transitionEc2($params, $instances, 48, 'terminated', 'TerminatingInstances', rejectTerminated: false),
        };
    }

    private function getEc2Instance(array $instances, string $id): array
    {
        if (!isset($instances[$id])) {
            throw new AwsException('InvalidInstanceID.NotFound', "The instance ID '{$id}' does not exist.", 400);
        }
        return $instances[$id];
    }

    private function transitionEc2(
        array $params,
        array &$instances,
        int $code,
        string $name,
        string $key,
        bool $rejectTerminated
    ): array {
        $ids = $params['InstanceIds'] ?? $params['instance_ids'] ?? [];
        if (is_string($ids)) {
            $ids = array_values(array_filter(array_map('trim', explode(',', $ids))));
        }
        if (!is_array($ids) || $ids === []) {
            throw new AwsException('MissingParameter', 'InstanceIds is required.', 400);
        }

        $changes = [];
        foreach ($ids as $id) {
            if (!is_string($id) || $id === '') {
                throw new AwsException('InvalidInstanceID.Malformed', 'Invalid instance ID.', 400);
            }
            $inst = $this->getEc2Instance($instances, $id);
            $prev = $inst['State'];
            $prevName = $prev['Name'] ?? '';

            if ($rejectTerminated && $prevName === 'terminated') {
                throw new AwsException('IncorrectInstanceState', "Instance {$id} is terminated.", 400);
            }

            $instances[$id]['State'] = ['Code' => $code, 'Name' => $name];
            if ($name === 'terminated' && $prevName !== 'terminated') {
                $instances[$id]['TerminatedAt'] = gmdate('c');
            }

            $changes[] = [
                'InstanceId'    => $id,
                'PreviousState' => $prev,
                'CurrentState'  => $instances[$id]['State'],
            ];
        }

        return [$key => $changes];
    }

    // -------------------------------------------------------------------------
    // SMS (SNS)
    // -------------------------------------------------------------------------
    private function simulateSms(string $action, array $params, array &$state, bool &$stateDirty): array
    {
        $sms = &$state['sms'];

        return match ($action) {
            'Publish' => (function () use ($params, &$sms): array {
                $message = $this->scalarParam($params, ['Message', 'message'], '');
                if ($message === '') {
                    throw new AwsException('InvalidParameter', 'Message is required for Publish.', 400);
                }
                $phone = $this->nullableScalarParam($params, ['PhoneNumber', 'phone_number']);
                $topicArn = $this->nullableScalarParam($params, ['TopicArn', 'topic_arn']);
                if (($phone === null || $phone === '') && ($topicArn === null || $topicArn === '')) {
                    throw new AwsException('InvalidParameter', 'PhoneNumber or TopicArn is required for Publish.', 400);
                }
                $msgId = 'sms-' . bin2hex(random_bytes(8));
                $record = [
                    'MessageId'   => $msgId,
                    'PhoneNumber' => $phone,
                    'TopicArn'    => $topicArn,
                    'Message'     => $message,
                    'SentAt'      => gmdate('c'),
                ];
                $sms['messages'][] = $record;
                if (count($sms['messages']) > 500) {
                    $sms['messages'] = array_slice($sms['messages'], -500);
                }
                return ['MessageId' => $msgId, 'Record' => $record];
            })(),
            'CreateTopic' => (function () use ($params, &$sms): array {
                $name = preg_replace('/[^A-Za-z0-9_-]/', '-', $this->scalarParam($params, ['Name', 'name'], 'default-topic')) ?: 'default-topic';
                $arn = "arn:aws:sns:eu-west-2:123456789012:{$name}";
                $sms['topics'][$arn] = ['TopicArn' => $arn, 'Name' => $name];
                return ['TopicArn' => $arn];
            })(),
            'ListTopics' => ['Topics' => array_values($sms['topics'])],
            'Subscribe' => (function () use ($params, &$sms): array {
                $topicArn = $this->scalarParam($params, ['TopicArn', 'topic_arn'], 'arn:aws:sns:eu-west-2:123456789012:topic');
                $subArn = $topicArn . ':' . substr(bin2hex(random_bytes(4)), 0, 8);
                $sub = [
                    'SubscriptionArn' => $subArn,
                    'Protocol'        => $this->scalarParam($params, ['Protocol', 'protocol'], 'sms'),
                    'Endpoint'        => $this->scalarParam($params, ['Endpoint', 'endpoint'], ''),
                ];
                $sms['subscriptions'][] = $sub;
                return $sub;
            })(),
            'GetSMSAttributes' => [
                'attributes' => [
                    'DefaultSMSType'                    => 'Transactional',
                    'MonthlySpendLimit'                 => '10.00',
                    'DeliveryStatusSuccessSamplingRate' => '100',
                ],
            ],
        };
    }

    // -------------------------------------------------------------------------
    // Buckets (S3)
    // -------------------------------------------------------------------------
    private function simulateBuckets(
        string $action,
        array $params,
        array &$state,
        bool &$stateDirty,
        array &$pendingBucketDirs
    ): array {
        $buckets = &$state['s3']['buckets'];

        return match ($action) {
            'ListBuckets' => [
                'Buckets' => array_map(
                    static fn(string $name, array $b): array => ['Name' => $name, 'CreationDate' => $b['created_at']],
                    array_keys($buckets),
                    $buckets
                ),
            ],
            'CreateBucket' => (function () use ($params, &$buckets): array {
                $name = $this->validateBucketName($this->scalarParam($params, ['Bucket', 'bucket'], ''));
                if (!isset($buckets[$name])) {
                    $buckets[$name] = ['created_at' => gmdate('c'), 'objects' => []];
                }
                return ['Location' => "/{$name}", 'Bucket' => $name];
            })(),
            'DeleteBucket' => (function () use ($params, &$buckets, &$pendingBucketDirs): array {
                $name = $this->validateBucketName($this->scalarParam($params, ['Bucket', 'bucket'], ''));
                if (!isset($buckets[$name])) {
                    throw new AwsException('NoSuchBucket', "Bucket '{$name}' does not exist.", 404);
                }
                if (!empty($buckets[$name]['objects'])) {
                    throw new AwsException('BucketNotEmpty', "Bucket '{$name}' is not empty.", 409);
                }
                unset($buckets[$name]);
                $pendingBucketDirs[] = $this->bucketDir($name);
                return ['Deleted' => $name];
            })(),
            'HeadBucket' => (function () use ($params, $buckets): array {
                $name = $this->validateBucketName($this->scalarParam($params, ['Bucket', 'bucket'], ''));
                if (!isset($buckets[$name])) {
                    throw new AwsException('NoSuchBucket', "Bucket '{$name}' does not exist.", 404);
                }
                return ['Exists' => true, 'Bucket' => $name];
            })(),
            'PutObject' => (function () use ($params, &$buckets): array {
                $bucket = $this->validateBucketName($this->scalarParam($params, ['Bucket', 'bucket'], ''));
                if (!isset($buckets[$bucket])) {
                    throw new AwsException('NoSuchBucket', "Bucket '{$bucket}' does not exist.", 404);
                }
                $key = $this->scalarParam($params, ['Key', 'key'], '');
                if ($key === '') {
                    throw new AwsException('InvalidArgument', 'Key is required.', 400);
                }
                $rawBody = $params['Body'] ?? $params['body'] ?? '';
                $content = is_scalar($rawBody) ? (string) $rawBody : json_encode($rawBody, JSON_THROW_ON_ERROR);
                $etag = md5($content);
                $blobKey = sha1($key);
                $blobPath = $this->blobPath($bucket, $blobKey);
                $this->ensureDir(dirname($blobPath));
                file_put_contents($blobPath, $content);

                $buckets[$bucket]['objects'][$key] = [
                    'Key'          => $key,
                    'Size'         => strlen($content),
                    'ETag'         => '"' . $etag . '"',
                    'BlobKey'      => $blobKey,
                    'LastModified' => gmdate('c'),
                ];
                return ['ETag' => '"' . $etag . '"', 'Key' => $key];
            })(),
            'GetObject' => (function () use ($params, $buckets): array {
                $bucket = $this->validateBucketName($this->scalarParam($params, ['Bucket', 'bucket'], ''));
                if (!isset($buckets[$bucket])) {
                    throw new AwsException('NoSuchBucket', "Bucket '{$bucket}' does not exist.", 404);
                }
                $key = $this->scalarParam($params, ['Key', 'key'], '');
                $obj = $buckets[$bucket]['objects'][$key] ?? null;
                if (!$obj) {
                    throw new AwsException('NoSuchKey', "Object '{$key}' not found in bucket '{$bucket}'.", 404);
                }
                $blobKey = (string) ($obj['BlobKey'] ?? sha1($key));
                $blobPath = $this->blobPath($bucket, $blobKey);
                $obj['Body'] = is_file($blobPath) ? (string) file_get_contents($blobPath) : '';
                return $obj;
            })(),
            'ListObjectsV2' => (function () use ($params, $buckets): array {
                $bucket = $this->validateBucketName($this->scalarParam($params, ['Bucket', 'bucket'], ''));
                if (!isset($buckets[$bucket])) {
                    throw new AwsException('NoSuchBucket', "Bucket '{$bucket}' does not exist.", 404);
                }
                $objs = array_values($buckets[$bucket]['objects'] ?? []);
                return ['Name' => $bucket, 'KeyCount' => count($objs), 'Contents' => $objs];
            })(),
            'DeleteObject' => (function () use ($params, &$buckets): array {
                $bucket = $this->validateBucketName($this->scalarParam($params, ['Bucket', 'bucket'], ''));
                if (!isset($buckets[$bucket])) {
                    throw new AwsException('NoSuchBucket', "Bucket '{$bucket}' does not exist.", 404);
                }
                $key = $this->scalarParam($params, ['Key', 'key'], '');
                $blobKey = (string) ($buckets[$bucket]['objects'][$key]['BlobKey'] ?? sha1($key));
                $blobPath = $this->blobPath($bucket, $blobKey);
                unset($buckets[$bucket]['objects'][$key]);
                if (is_file($blobPath)) {
                    @unlink($blobPath);
                }
                return ['DeleteMarker' => true, 'Key' => $key];
            })(),
        };
    }

    private function validateBucketName(string $name): string
    {
        $bucket = strtolower(trim($name));
        if (
            str_contains($bucket, '..') ||
            filter_var($bucket, FILTER_VALIDATE_IP) !== false ||
            preg_match('/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/', $bucket) !== 1
        ) {
            throw new AwsException('InvalidBucketName', "Invalid S3 bucket name '{$name}'.", 400);
        }
        return $bucket;
    }

    private function bucketDir(string $bucket): string
    {
        return $this->storageDir . '/s3/' . $bucket;
    }

    private function blobPath(string $bucket, string $blobKey): string
    {
        return $this->bucketDir($bucket) . '/' . $blobKey;
    }

    // -------------------------------------------------------------------------
    // Lambda
    // -------------------------------------------------------------------------
    private function simulateLambda(string $action, array $params, array &$state, bool &$stateDirty): array
    {
        $fns = &$state['lambda']['functions'];

        return match ($action) {
            'ListFunctions' => ['Functions' => array_values($fns)],
            'CreateFunction' => (function () use ($params, &$fns): array {
                $name = $this->scalarParam($params, ['FunctionName', 'function_name'], 'demo-fn');
                $fn = [
                    'FunctionName' => $name,
                    'FunctionArn'  => "arn:aws:lambda:eu-west-2:123456789012:function:{$name}",
                    'Runtime'      => $this->scalarParam($params, ['Runtime', 'runtime'], 'provided.al2023'),
                    'Handler'      => $this->scalarParam($params, ['Handler', 'handler'], 'index.handler'),
                    'LastModified' => gmdate('c'),
                ];
                $fns[$name] = $fn;
                return $fn;
            })(),
            'GetFunction' => (function () use ($params, $fns): array {
                $name = $this->scalarParam($params, ['FunctionName', 'function_name'], '');
                if (!isset($fns[$name])) {
                    throw new AwsException('ResourceNotFoundException', "Function '{$name}' not found.", 404);
                }
                return ['Configuration' => $fns[$name]];
            })(),
            'Invoke' => (function () use ($params, $fns): array {
                $name = $this->scalarParam($params, ['FunctionName', 'function_name'], '');
                if (!isset($fns[$name])) {
                    throw new AwsException('ResourceNotFoundException', "Function '{$name}' not found.", 404);
                }
                return [
                    'StatusCode'      => 200,
                    'ExecutedVersion' => '$LATEST',
                    'Payload'         => [
                        'simulated' => true,
                        'function'  => $name,
                        'echo'      => $params['Payload'] ?? $params['payload'] ?? [],
                    ],
                ];
            })(),
            'DeleteFunction' => (function () use ($params, &$fns): array {
                $name = $this->scalarParam($params, ['FunctionName', 'function_name'], '');
                unset($fns[$name]);
                return ['Deleted' => $name];
            })(),
            'ListEventSourceMappings' => ['EventSourceMappings' => []],
        };
    }

    // -------------------------------------------------------------------------
    // SQS
    // -------------------------------------------------------------------------
    private function simulateSqs(string $action, array $params, array &$state, bool &$stateDirty): array
    {
        $queues = &$state['sqs']['queues'];

        return match ($action) {
            'CreateQueue' => (function () use ($params, &$queues): array {
                $raw = $this->scalarParam($params, ['QueueName', 'queue_name'], '');
                if ($raw === '') {
                    throw new AwsException('MissingParameter', 'QueueName is required.', 400);
                }
                $name = $this->sanitizeQueueName($raw);
                $url = "http://localhost/sqs/{$name}";
                $queues[$name] = $queues[$name] ?? ['QueueUrl' => $url, 'Messages' => []];
                return ['QueueUrl' => $url];
            })(),
            'ListQueues' => [
                'QueueUrls' => array_map(static fn(array $q): string => $q['QueueUrl'], array_values($queues)),
            ],
            'SendMessage' => (function () use ($params, &$queues): array {
                $name = $this->resolveExistingQueue($params, $queues);
                $rawBody = $params['MessageBody'] ?? $params['body'] ?? '';
                $body = is_scalar($rawBody) ? (string) $rawBody : json_encode($rawBody, JSON_THROW_ON_ERROR);
                $msgId = bin2hex(random_bytes(8));
                $receipt = base64_encode($msgId . ':' . microtime(true));
                $queues[$name]['Messages'][] = [
                    'MessageId'     => $msgId,
                    'ReceiptHandle' => $receipt,
                    'Body'          => $body,
                    'VisibleAt'     => 0,
                ];
                if (count($queues[$name]['Messages']) > 500) {
                    $queues[$name]['Messages'] = array_slice($queues[$name]['Messages'], -500);
                }
                return ['MessageId' => $msgId, 'MD5OfBody' => md5($body)];
            })(),
            'ReceiveMessage' => (function () use ($params, &$queues): array {
                $name = $this->resolveExistingQueue($params, $queues);
                $max = max(1, min(10, (int) ($params['MaxNumberOfMessages'] ?? 1)));
                $visibilityTimeout = max(0, min(43200, (int) ($params['VisibilityTimeout'] ?? 30)));
                $now = time();
                $visible = [];

                foreach ($queues[$name]['Messages'] as &$msg) {
                    if (($msg['VisibleAt'] ?? 0) <= $now) {
                        $msg['VisibleAt'] = $now + $visibilityTimeout;
                        $copy = $msg;
                        unset($copy['VisibleAt']);
                        $visible[] = $copy;
                        if (count($visible) >= $max) {
                            break;
                        }
                    }
                }
                unset($msg);

                return ['Messages' => $visible];
            })(),
            'DeleteMessage' => (function () use ($params, &$queues): array {
                $name = $this->resolveExistingQueue($params, $queues);
                $receipt = $this->scalarParam($params, ['ReceiptHandle', 'receipt_handle'], '');
                $queues[$name]['Messages'] = array_values(array_filter(
                    $queues[$name]['Messages'],
                    static fn(array $m): bool => ($m['ReceiptHandle'] ?? '') !== $receipt
                ));
                return ['Deleted' => true];
            })(),
        };
    }

    private function sanitizeQueueName(string $name): string
    {
        $clean = basename(str_replace('\\', '/', trim($name)));
        if (preg_match('/^[A-Za-z0-9_-]{1,80}(\.fifo)?$/', $clean) !== 1) {
            throw new AwsException('InvalidParameterValue', 'Invalid queue name.', 400);
        }
        return $clean;
    }

    private function resolveExistingQueue(array $params, array $queues): string
    {
        $raw = $this->nullableScalarParam($params, ['QueueUrl', 'queue_url', 'QueueName', 'queue_name']);
        if ($raw === null || trim($raw) === '') {
            throw new AwsException('MissingParameter', 'QueueUrl or QueueName is required.', 400);
        }

        $segment = basename((string) (parse_url($raw, PHP_URL_PATH) ?: $raw));
        $name = $this->sanitizeQueueName($segment);

        if (!isset($queues[$name])) {
            throw new AwsException('AWS.SimpleQueueService.NonExistentQueue', 'Queue does not exist.', 400);
        }

        return $name;
    }

    // -------------------------------------------------------------------------
    // IAM
    // -------------------------------------------------------------------------
    private function simulateIam(string $action, array $params, array &$state, bool &$stateDirty): array
    {
        $iam = &$state['iam'];

        return match ($action) {
            'GetCallerIdentity' => [
                'UserId'  => 'AIDASIMULATOR123456',
                'Account' => '123456789012',
                'Arn'     => 'arn:aws:iam::123456789012:root',
            ],
            'ListUsers' => ['Users' => array_values($iam['users'])],
            'CreateUser' => (function () use ($params, &$iam): array {
                $raw = $this->scalarParam($params, ['UserName', 'user_name'], 'dev-user');
                $name = preg_replace('/[^A-Za-z0-9+=,.@_-]/', '', $raw) ?: 'dev-user';
                if (isset($iam['users'][$name])) {
                    throw new AwsException('EntityAlreadyExists', "User '{$name}' already exists.", 409);
                }
                $user = [
                    'UserName'   => $name,
                    'Arn'        => "arn:aws:iam::123456789012:user/{$name}",
                    'CreateDate' => gmdate('c'),
                ];
                $iam['users'][$name] = $user;
                return ['User' => $user];
            })(),
            'ListRoles' => [
                'Roles' => [
                    ['RoleName' => 'SharpishlyLambdaRole', 'Arn' => 'arn:aws:iam::123456789012:role/SharpishlyLambdaRole'],
                ],
            ],
        };
    }

    // -------------------------------------------------------------------------
    // State & Parameter Helpers
    // -------------------------------------------------------------------------
    private function scalarParam(array $params, array $keys, string $default): string
    {
        $val = $this->nullableScalarParam($params, $keys);
        return $val ?? $default;
    }

    private function nullableScalarParam(array $params, array $keys): ?string
    {
        foreach ($keys as $key) {
            if (!array_key_exists($key, $params) || $params[$key] === null) {
                continue;
            }
            if (!is_scalar($params[$key])) {
                throw new InvalidArgumentException("Parameter '{$key}' must be a scalar.");
            }
            return (string) $params[$key];
        }
        return null;
    }

    private function loadState(): array
    {
        $default = [
            'ec2'    => ['instances' => []],
            'sms'    => ['topics' => [], 'subscriptions' => [], 'messages' => []],
            's3'     => ['buckets' => []],
            'lambda' => ['functions' => []],
            'sqs'    => ['queues' => []],
            'iam'    => ['users' => []],
        ];

        if (!is_file($this->stateFile)) {
            return $default;
        }

        $decoded = json_decode((string) file_get_contents($this->stateFile), true);
        return is_array($decoded) ? array_replace_recursive($default, $decoded) : $default;
    }

    private function saveState(array $state): void
    {
        $tmp = $this->stateFile . '.tmp.' . bin2hex(random_bytes(4));
        $json = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        if (file_put_contents($tmp, $json . PHP_EOL) === false || !rename($tmp, $this->stateFile)) {
            @unlink($tmp);
            throw new RuntimeException('Failed to persist AWS simulator state.');
        }
    }

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException("Cannot create storage dir: {$dir}");
        }
    }

    private function removeDir(string $dir): void
    {
        if (!is_dir($dir)) {
            return;
        }
        $items = scandir($dir);
        if ($items !== false) {
            foreach ($items as $item) {
                if ($item === '.' || $item === '..') {
                    continue;
                }
                $path = $dir . '/' . $item;
                is_dir($path) ? $this->removeDir($path) : @unlink($path);
            }
        }
        @rmdir($dir);
    }
}
