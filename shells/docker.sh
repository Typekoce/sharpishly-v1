# Services catalog & daemon ping/version
curl -s "http://sharpishly2.test/php/docker/services" | jq
curl -s -X POST "http://sharpishly2.test/php/docker/system" \
  -H "Content-Type: application/json" \
  -d '{"action":"Ping"}' | jq

# Images: pull & inspect
curl -s -X POST "http://sharpishly2.test/php/docker/images" \
  -H "Content-Type: application/json" \
  -d '{"action":"PullImage","params":{"image":"php","tag":"8.4-fpm"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/docker/images" \
  -H "Content-Type: application/json" \
  -d '{"action":"InspectImage","params":{"image":"php:8.4-fpm"}}' | jq

# Containers: create, start, logs, stop, remove
curl -s -X POST "http://sharpishly2.test/php/docker/containers" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateContainer","params":{"image":"php:8.4-fpm","name":"sharpishly-app","cmd":["php-fpm"]}}' | jq

curl -s -X POST "http://sharpishly2.test/php/docker/containers" \
  -H "Content-Type: application/json" \
  -d '{"action":"StartContainer","params":{"id":"REPLACE_WITH_ID"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/docker/containers" \
  -H "Content-Type: application/json" \
  -d '{"action":"Logs","params":{"id":"REPLACE_WITH_ID","tail":20}}' | jq

# Networks & volumes
curl -s -X POST "http://sharpishly2.test/php/docker/networks" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateNetwork","params":{"name":"sharpishly-net","driver":"bridge","subnet":"172.28.0.0/16"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/docker/volumes" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateVolume","params":{"name":"sharpishly-storage"}}' | jq
