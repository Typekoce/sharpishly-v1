#!/usr/bin/env bash
# Smoke test for the TypeScript, Go, Rust and AWS endpoints.
# Usage: BASE_URL=http://localhost:8000 ./test_endpoints.sh
# Optional: AUTH_HEADER="Authorization: Bearer ..."
#           TYPESCRIPT_TEMPLATE, GO_TEMPLATE, RUST_TEMPLATE (default: http_tool)
set -uo pipefail

BASE_URL="${BASE_URL:-http://sharpishly2.test}"
NAME="smoke_test_$(date +%s)"
FAILED=0
BODY_FILE="$(mktemp)"
trap 'rm -f "$BODY_FILE"' EXIT

# request METHOD PATH [JSON]
request() {
    local method=$1 path=$2 data=${3:-} status
    local args=(-sS --max-time 60 -o "$BODY_FILE" -w '%{http_code}' -X "$method")
    [[ -n ${AUTH_HEADER:-} ]] && args+=(-H "$AUTH_HEADER")
    [[ -n $data ]] && args+=(-H 'Content-Type: application/json' -d "$data")

    : > "$BODY_FILE"
    printf '\n== %s %s\n' "$method" "$path"
    status=$(curl "${args[@]}" "$BASE_URL/$path")
    printf 'HTTP %s\n' "$status"
    cat "$BODY_FILE"; echo

    if [[ $status != 2* ]] || grep -qE '"(ok|success)": *false' "$BODY_FILE"; then
        echo 'FAIL'
        FAILED=$((FAILED + 1))
        return 1
    fi
}

for lang in typescript go rust; do
    api="api/$lang/tools"
    var="${lang^^}_TEMPLATE"
    template="${!var:-http_tool}"

    request GET "$api"
    if request POST "$api/build" \
        "{\"name\":\"$NAME\",\"template\":\"$template\",\"description\":\"Smoke test\",\"params\":[]}"; then
        request GET "$api/show?name=$NAME"
        request POST "$api/validate" "{\"name\":\"$NAME\"}"
        request POST "$api/delete" "{\"name\":\"$NAME\"}"
    else
        echo "Skipping show, validate and delete for $lang: build failed."
    fi
done

# AWS has one endpoint; call the read-only list action for each service.
for pair in ec2:DescribeInstances buckets:ListBuckets lambda:ListFunctions \
            sqs:ListQueues sms:ListTopics iam:ListUsers; do
    request POST aws/request \
        "{\"service\":\"${pair%:*}\",\"action\":\"${pair#*:}\",\"params\":{}}"
done

printf '\n%s request(s) failed.\n' "$FAILED"
[[ $FAILED -eq 0 ]]
