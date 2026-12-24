curl -sS -X GET "${BASE_URL}/api/rust/tools"
curl -sS -X GET "${BASE_URL}/api/rust/tools/show?name=fetch_ticket"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket","template":"stdio_tool","description":"Read stdin JSON tool","params":[{"name":"ticket_id","type":"string"},{"name":"payload","type":"Record<string, unknown>"}]}' \
  "${BASE_URL}/api/rust/tools/build"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/rust/tools/validate"
curl -sS -X POST -H "Content-Type: application/json" \
  -d '{"name":"fetch_ticket"}' \
  "${BASE_URL}/api/rust/tools/delete"