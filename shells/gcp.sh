# Services catalog
curl -s "http://sharpishly2.test/php/gcp/services" | jq

# Compute Engine
curl -s -X POST "http://sharpishly2.test/php/gcp/compute" \
  -H "Content-Type: application/json" \
  -d '{"action":"InsertInstance","params":{"project":"sharpishly-dev","zone":"europe-west2-a","name":"web-lon-01","machineType":"e2-micro"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/compute" \
  -H "Content-Type: application/json" \
  -d '{"action":"ListInstances","params":{"project":"sharpishly-dev","zone":"europe-west2-a"}}' | jq

# Cloud Storage (bucket + blob)
curl -s -X POST "http://sharpishly2.test/php/gcp/storage" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateBucket","params":{"bucket":"sharpishly-gcs-artifacts","location":"EUROPE-WEST2"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/storage" \
  -H "Content-Type: application/json" \
  -d '{"action":"InsertObject","params":{"bucket":"sharpishly-gcs-artifacts","name":"notes.txt","body":"hello gcp"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/storage" \
  -H "Content-Type: application/json" \
  -d '{"action":"GetObject","params":{"bucket":"sharpishly-gcs-artifacts","name":"notes.txt"}}' | jq

# Pub/Sub
curl -s -X POST "http://sharpishly2.test/php/gcp/pubsub" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateTopic","params":{"topic":"email-triage"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/pubsub" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateSubscription","params":{"topic":"email-triage","subscription":"worker-sub"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/pubsub" \
  -H "Content-Type: application/json" \
  -d '{"action":"Publish","params":{"topic":"email-triage","data":"{\"id\":\"42\"}"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/pubsub" \
  -H "Content-Type: application/json" \
  -d '{"action":"Pull","params":{"subscription":"worker-sub","maxMessages":5,"ackDeadlineSeconds":30}}' | jq

# Cloud Functions, IAM & Cloud Run
curl -s -X POST "http://sharpishly2.test/php/gcp/functions" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateFunction","params":{"name":"triage-fn","runtime":"python312","entryPoint":"handler"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/iam" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateServiceAccount","params":{"project":"sharpishly-dev","accountId":"ci-deployer","displayName":"CI Deployer"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/gcp/run" \
  -H "Content-Type: application/json" \
  -d '{"action":"DeployService","params":{"name":"sharpishly-api","region":"europe-west2","image":"gcr.io/sharpishly/api:v2"}}' | jq
