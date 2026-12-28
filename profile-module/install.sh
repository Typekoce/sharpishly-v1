#!/usr/bin/env bash
# Usage: bash install.sh /path/to/sharpishly   (safe to run more than once)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cd "${1:?Usage: bash install.sh /path/to/sharpishly}"
[[ -f build.sh ]] || { echo "No build.sh here. Is this the project root?" >&2; exit 1; }
cp -R "$here/files/." .

# add FILE MARKER PERL_EXPRESSION
add() {
    [[ -f $1 ]] || { echo "MANUAL: $1 not found"; return; }
    grep -qF -- "$2" "$1" || perl -0 -pi -e "$3" "$1"
    grep -qF -- "$2" "$1" || echo "MANUAL: add $2 to $1"
}
js=build/javascript/controllers
add build.sh 'controllers/profile_controller.js' 's{^([ \t]*)(build/javascript/core/global\.js)}{$1build/javascript/controllers/profile_controller.js\n$1$2}m'
add build.sh 'css/profile.css' 's{^([ \t]*)(build/css/aws\.css)}{$1build/css/profile.css\n$1$2}m'
add build/javascript/core/app_routes.js 'ProfileController' 's{(const pages = \{\n)}{$1        profile: () => ProfileController.index(),\n}'
add $js/login_controller.js 'app.greet()' 's{(\n([ \t]*)this\.showProfile\(res\.user\);)(\n[ \t]*this\.setStatus\(isReg)}{$1\n$2void app.greet();$3}'
add $js/login_controller.js "app.flash('')" 's{(\n([ \t]*)this\.showGuest\(\);)(\n[ \t]*this\.setStatus\(\x27Signed out)}{$1\n$2app.flash(\x27\x27);$3}'
# The flash message replaces the earlier note on the home page.
[[ -f $js/home_controller.js ]] && perl -pi -e 's{^\s*void this\.showUser\(\);\n}{}' $js/home_controller.js

./build.sh
