# Services catalog
curl -s "http://sharpishly2.test/php/jira/services" | jq

# Projects
curl -s -X POST "http://sharpishly2.test/php/jira/projects" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateProject","params":{"projectKey":"SHARP","name":"Sharpishly Core","lead":"paul"}}' | jq

# Issues: create, comment, transition, search
curl -s -X POST "http://sharpishly2.test/php/jira/issues" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateIssue","params":{"projectKey":"SHARP","summary":"Harden router allowlist","issueType":"Task","priority":"High"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/jira/issues" \
  -H "Content-Type: application/json" \
  -d '{"action":"AddComment","params":{"issueKey":"SHARP-1","body":"Verified BaseController routing."}}' | jq

curl -s -X POST "http://sharpishly2.test/php/jira/issues" \
  -H "Content-Type: application/json" \
  -d '{"action":"TransitionIssue","params":{"issueKey":"SHARP-1","transition":"done"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/jira/issues" \
  -H "Content-Type: application/json" \
  -d '{"action":"SearchIssues","params":{"projectKey":"SHARP","status":"Done"}}' | jq

# Boards & sprints
curl -s -X POST "http://sharpishly2.test/php/jira/boards" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateBoard","params":{"projectKey":"SHARP","name":"Sharpishly Scrum","type":"scrum"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/jira/sprints" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateSprint","params":{"boardId":1,"name":"Sprint 12"}}' | jq

# Users & webhooks
curl -s -X POST "http://sharpishly2.test/php/jira/users" \
  -H "Content-Type: application/json" \
  -d '{"action":"CreateUser","params":{"email":"ci@sharpishly.com","displayName":"CI Bot"}}' | jq

curl -s -X POST "http://sharpishly2.test/php/jira/webhooks" \
  -H "Content-Type: application/json" \
  -d '{"action":"RegisterWebhook","params":{"name":"deploy-hook","url":"http://sharpishly2.test/php/jira/webhook-sink","events":["jira:issue_created"]}}' | jq
