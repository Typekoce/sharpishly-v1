curl -sS -X GET "${BASE_URL}/api/typescript/tools"
curl -sS -X GET "${BASE_URL}/api/typescript/tools/show?name=fetch_ticket"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket","template":"http_tool","description":"Fetch support ticket","params":[{"name":"ticket_id","type":"string"},{"name":"include_logs","type":"boolean"}]}' \
  "${BASE_URL}/api/typescript/tools/build"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/typescript/tools/validate"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/typescript/tools/delete"