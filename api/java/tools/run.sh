curl -sS -X GET "${BASE_URL}/api/java/tools"
curl -sS -X GET "${BASE_URL}/api/java/tools/show?name=fetch_ticket"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket","template":"http_tool","description":"Java HTTP tool","params":[{"name":"ticket_id","type":"string"},{"name":"dry_run","type":"boolean"}]}' \
  "${BASE_URL}/api/java/tools/build"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/java/tools/validate"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/java/tools/delete"