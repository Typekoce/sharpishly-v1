#!/bin/bash

docker build -t ts-builder docker/ts-builder
docker run -d --name ts-builder --restart unless-stopped \
  --network none \
  -v "$PWD/app/php/storage/ts-tools:/work:ro" \
  ts-builder sleep infinity
