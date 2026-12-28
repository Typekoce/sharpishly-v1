#!/usr/bin/env bash
# Run from the project root.
set -euo pipefail
cat > /tmp/terms.pl <<'EOF'
s{^[ \t]*if \(this\.mode === 'register' && !app\.el\('auth-terms'\)\.checked\).*\n}{}mg;
s{app\.el\('auth-terms'\)\.required = reg;}{app.el('auth-terms').required = false; // requireTerms() checks it};
unless (/requireTerms\(\) \{/) {
    s{(async startProvider\(provider\) \{\n)}{$1        if (!this.requireTerms()) return;\n};
    s{(async submitAuth\(\) \{\n)}{$1        if (!this.requireTerms()) return;\n};
    s{([ \t]*async submitAuth\(\) \{)}{    requireTerms() {
        const box = app.el('auth-terms');
        if (box.checked) return true;

        const message = 'Please tick the terms and conditions box first.';
        app.flash(message, 'error');
        this.setStatus(message, true);
        app.el('flash').scrollIntoView({ block: 'nearest' });
        box.addEventListener('change', () => { app.flash(''); this.setStatus(''); }, { once: true });
        return false;
    },

$1};
}
EOF
cat > /tmp/move.pl <<'EOF'
if (s{^[ \t]*(<label class="auth-check"><input id="auth-terms".*?</label>)[ \t]*\n}{}m) {
    my $l = $1;
    s{^([ \t]*)(<button[^>]*(?:auth-provider|auth-google))}{$1$l\n$1$2}m;
}
EOF
perl -0 -pi /tmp/terms.pl build/javascript/controllers/login_controller.js
perl -0 -pi /tmp/move.pl public/views/pages/login.html
./build.sh
grep -q 'requireTerms()' public/script.js && echo 'Terms check added' || echo 'NOT added: send me login_controller.js'
grep -q 'alert-close' public/script.js || echo 'app.flash() is missing: install profile-module.zip for the flash alert'
