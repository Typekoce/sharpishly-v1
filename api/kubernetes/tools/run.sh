BASE_URL="http://127.0.0.1:8080"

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