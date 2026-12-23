# Catalog & unified request
curl -s "http://sharpishly2.test/php/aws/services" | jq
curl -s "http://sharpishly2.test/php/aws/request?service=ec2&Action=DescribeRegions" | jq

# EC2
curl -s -X POST "http://sharpishly2.test/php/aws/ec2" \
  -H "Content-Type: application/json" \
  -d '{"action":"RunInstances","params":{"ImageId":"ami-0abcdef1234567890","InstanceType":"t3.micro","MaxCount":1}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/ec2" \
  -H "Content-Type: application/json" \
  -d '{"action":"DescribeInstances","params":{}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/ec2" \
  -H "Content-Type: application/json" \
  -d '{"action":"StopInstances","params":{"InstanceIds":["i-REPLACE_WITH_ID"]}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/ec2" \
  -H "Content-Type: application/json" \
  -d '{"action":"StartInstances","params":{"InstanceIds":["i-REPLACE_WITH_ID"]}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/ec2" \
  -H "Content-Type: application/json" \
  -d '{"action":"TerminateInstances","params":{"InstanceIds":["i-REPLACE_WITH_ID"]}}' | jq

# SMS (SNS)
curl -s -X POST "http://sharpishly2.test/php/aws/sms" \
  -H "Content-Type: application/json" \
  -d '{"action":"Publish","params":{"PhoneNumber":"+447700900123","Message":"Deployment complete"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/sms" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateTopic","params":{"Name":"deploy-alerts"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/sms" \
  -H "Content-Type: application/json" \
  -d '{"action":"ListTopics","params":{}}' | jq

# S3 Buckets & Objects (dotted bucket names supported)
curl -s -X POST "http://sharpishly2.test/php/aws/buckets" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateBucket","params":{"Bucket":"sharpishly.artifacts"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/buckets" \
  -H "Content-Type: application/json" \
  -d '{"action":"PutObject","params":{"Bucket":"sharpishly.artifacts","Key":"notes.txt","Body":"hello s3"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/buckets" \
  -H "Content-Type: application/json" \
  -d '{"action":"GetObject","params":{"Bucket":"sharpishly.artifacts","Key":"notes.txt"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/buckets" \
  -H "Content-Type: application/json" \
  -d '{"action":"ListObjectsV2","params":{"Bucket":"sharpishly.artifacts"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/buckets" \
  -H "Content-Type: application/json" \
  -d '{"action":"DeleteObject","params":{"Bucket":"sharpishly.artifacts","Key":"notes.txt"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/buckets" \
  -H "Content-Type: application/json" \
  -d '{"action":"DeleteBucket","params":{"Bucket":"sharpishly.artifacts"}}' | jq

# Lambda
curl -s -X POST "http://sharpishly2.test/php/aws/lambda" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateFunction","params":{"FunctionName":"triage-fn","Runtime":"provided.al2023","Handler":"index.handler"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/lambda" \
  -H "Content-Type: application/json" \
  -d '{"action":"Invoke","params":{"FunctionName":"triage-fn","Payload":{"job":"inbox"}}}' | jq

# SQS
curl -s -X POST "http://sharpishly2.test/php/aws/sqs" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateQueue","params":{"QueueName":"email-triage"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/sqs" \
  -H "Content-Type: application/json" \
  -d '{"action":"SendMessage","params":{"QueueUrl":"http://localhost/sqs/email-triage","MessageBody":"{\"id\":\"42\"}"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/sqs" \
  -H "Content-Type: application/json" \
  -d '{"action":"ReceiveMessage","params":{"QueueName":"email-triage","MaxNumberOfMessages":5,"VisibilityTimeout":30}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/sqs" \
  -H "Content-Type: application/json" \
  -d '{"action":"DeleteMessage","params":{"QueueName":"email-triage","ReceiptHandle":"REPLACE_WITH_RECEIPT"}}' | jq

# IAM
curl -s -X POST "http://sharpishly2.test/php/aws/iam" \
  -H "Content-Type: application/json" \
  -d '{"action":"GetCallerIdentity","params":{}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/iam" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateUser","params":{"UserName":"ci-deployer"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/aws/iam" \
  -H "Content-Type: application/json" \
  -d '{"action":"ListUsers","params":{}}' | jq
