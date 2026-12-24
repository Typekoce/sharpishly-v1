curl -sS -X GET "${BASE_URL}/api/go/tools"
curl -sS -X GET "${BASE_URL}/api/go/tools/show?name=fetch_ticket"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket","template":"http_tool","description":"Fetch support ticket","params":[{"name":"ticket_id","type":"string"},{"name":"retries","type":"number"}]}' \
  "${BASE_URL}/api/go/tools/build"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/go/tools/validate"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/go/tools/delete"