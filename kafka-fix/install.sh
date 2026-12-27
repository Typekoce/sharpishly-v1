#!/usr/bin/env bash
# Usage: bash install.sh /path/to/sharpishly   (safe to run more than once)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cd "${1:?Usage: bash install.sh /path/to/sharpishly}"
[[ -f build.sh ]] || { echo "No build.sh here. Is this the project root?" >&2; exit 1; }
cp -R "$here/files/." .

add() {
    [[ -f $1 ]] || { echo "MANUAL: $1 not found"; return; }
    grep -q -- "$2" "$1" || perl -0 -pi -e "$3" "$1"
    grep -q -- "$2" "$1" || echo "MANUAL: add $2 to $1"
}
js=build/javascript/controllers
add build.sh 'controllers/kafka_controller.js' 's{^([ \t]*)(build/javascript/core/global\.js)}{$1build/javascript/controllers/kafka_controller.js\n$1$2}m'
add build.sh 'css/kafka.css' 's{^([ \t]*)(build/css/aws\.css)}{$1build/css/kafka.css\n$1$2}m'
add build/javascript/core/app_routes.js 'KafkaController' 's{(const pages = \{\n)}{$1        kafka: () => KafkaController.index(),\n}'
add $js/modules_controller.js "datapage: 'kafka'" 's{(links\(\)\s*\{\s*return\s*\[)}{$1\n            { datapage: \x27kafka\x27, tag: \x27DevOps\x27, title: \x27Kafka\x27, route: \x27kafka\x27 },}'

./build.sh
echo "Now add the KAFKA_ settings to env.php (see README)."
