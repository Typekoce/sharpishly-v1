# Check mode & supported services
curl -s "http://sharpishly2.test/php/himalaya/services" | jq

# List envelopes in INBOX
curl -s -X POST "http://sharpishly2.test/php/himalaya/envelopes" \
  -H "Content-Type: application/json" \
  -d '{"action":"ListEnvelopes","params":{"folder":"INBOX","page":1,"page_size":20}}' | jq

# Send a message (simulated when HIMALAYA_SIMULATE=1 or binary absent)
curl -s -X POST "http://sharpishly2.test/php/himalaya/messages" \
  -H "Content-Type: application/json" \
  -d '{"action":"SendMessage","params":{"from":"ops@sharpishly.com","to":"team@sharpishly.com","subject":"Deploy OK","body":"Release completed."}}' | jq

# Flag an existing message
curl -s -X POST "http://sharpishly2.test/php/himalaya/messages" \
  -H "Content-Type: application/json" \
  -d '{"action":"FlagMessage","params":{"id":"msg_12345","flag":"Flagged"}}' | jq
