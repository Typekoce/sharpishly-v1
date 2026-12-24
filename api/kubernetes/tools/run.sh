#!/bin/bash

BASE_URL="http://sharpishly2.test"

curl -sS -X GET "${BASE_URL}/api/kubernetes/tools"
curl -sS -X GET "${BASE_URL}/api/kubernetes/tools/show?name=fetch_ticket"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket","template":"job_tool","description":"Run ticket worker job","params":[{"name":"ticket_id","type":"string"},{"name":"retries","type":"number"}]}' \
  "${BASE_URL}/api/kubernetes/tools/build"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/kubernetes/tools/validate"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/kubernetes/tools/delete"