#!/usr/bin/env bash
clear
set -euo pipefail
cd "$(dirname "$0")"

echo "[BUILD] Compiling CSS..."
CSS_FILES=(
    build/css/global.css
    build/css/home.css
    build/css/home_records.css
    build/css/syncapply.css
    build/css/health.css
    build/css/todo.css
    build/css/login.css
    build/css/ai.css
    build/css/articles.css
    build/css/agent.css
    build/css/chat.css
    build/css/phd.css
    build/css/jobs.css
    build/css/audio.css
    build/css/hcm.css
    build/css/grok.css
    build/css/portfolio.css
    build/css/oracle.css
    build/css/modules.css
    build/css/profile.css
    build/css/aws.css
    build/css/gcp.css
    build/css/typescript.css
    build/css/go.css
    build/css/rust.css
    build/css/kubernetes.css
    build/css/boomi.css
    build/css/docker.css
    build/css/java.css
    build/css/kotlin.css
    build/css/react.css
    build/css/azure.css
    build/css/python.css
    build/css/agentic.css
    build/css/kafka.css

    build/css/bake.css
    build/css/dockerfile.css
    build/css/testcases.css
    build/css/users.css
    build/css/nodejs.css
    build/css/sendgrid.css
    build/css/ajbell.css
    build/css/zoho.css
    build/css/twilio.css
    build/css/unity.css
    build/css/grafana.css
    build/css/prometheus.css
    build/css/nurelic.css
    build/css/sass.css
    build/css/jquery.css
    build/css/webpack.css
)
: > public/global.css
for css in "${CSS_FILES[@]}"; do
    if [ -f "$css" ]; then
        cat "$css" >> public/global.css
        printf '\n' >> public/global.css
    fi
done

echo "[BUILD] Compiling JavaScript..."
JS_FILES=(
    build/javascript/controllers/domain_controller.js
    build/javascript/core/app.js
    build/javascript/core/app_routes.js
    build/javascript/controllers/crud_controller.js
    build/javascript/controllers/bake_controller.js
    build/javascript/controllers/render_controller.js
    build/javascript/controllers/home_controller.js
    build/javascript/controllers/login_controller.js
    build/javascript/controllers/ai_controller.js
    build/javascript/controllers/articles_controller.js
    build/javascript/controllers/agent_controller.js
    build/javascript/controllers/context_controller.js
    build/javascript/controllers/multiple_prompts_controller.js
    build/javascript/controllers/chat_controller.js
    build/javascript/controllers/phd_controller.js
    build/javascript/controllers/job_apply_controller.js
    build/javascript/controllers/audio_controller.js
    build/javascript/controllers/himalaya_controller.js
    build/javascript/controllers/hcm_controller.js
    build/javascript/controllers/grok_controller.js
    build/javascript/controllers/oracle_controller.js
    build/javascript/controllers/modules_controller.js
    build/javascript/controllers/aws_controller.js
    build/javascript/controllers/gcp_controller.js
    build/javascript/controllers/tool_controller.js
    build/javascript/controllers/typescript_controller.js
    build/javascript/controllers/go_controller.js
    build/javascript/controllers/rust_controller.js
    build/javascript/controllers/kubernetes_controller.js
    build/javascript/controllers/boomi_controller.js
    build/javascript/controllers/docker_controller.js
    build/javascript/controllers/java_controller.js
    build/javascript/controllers/kotlin_controller.js
    build/javascript/controllers/react_controller.js
    build/javascript/controllers/azure_controller.js
    build/javascript/controllers/python_controller.js
    build/javascript/controllers/agentic_controller.js
    build/javascript/controllers/kafka_controller.js
    build/javascript/controllers/profile_controller.js
    build/javascript/controllers/dockerfile_controller.js
    build/javascript/controllers/testcases_controller.js
    build/javascript/controllers/users_controller.js
    build/javascript/controllers/nodejs_controller.js
    build/javascript/controllers/sendgrid_controller.js
    build/javascript/controllers/ajbell_controller.js
    build/javascript/controllers/zoho_controller.js
    build/javascript/controllers/twilio_controller.js
    build/javascript/controllers/unity_controller.js
    build/javascript/controllers/grafana_controller.js
    build/javascript/controllers/prometheus_controller.js
    build/javascript/controllers/nurelic_controller.js
    build/javascript/controllers/sass_controller.js
    build/javascript/controllers/jquery_controller.js
    build/javascript/controllers/webpack_controller.js
    build/javascript/core/global.js
)
: > public/script.js
for js in "${JS_FILES[@]}"; do
    if [ -f "$js" ]; then
        cat "$js" >> public/script.js
        printf '\n' >> public/script.js
    fi
done
echo "[SUCCESS] Frontend assets built."

rm app/php/src/views/oneapply/index.js
touch app/php/src/views/oneapply/index.js

echo "[BUILD] Compiling JavaScript..."
JS_FILES=(
    build/javascript/controllers/domain_controller.js
    build/javascript/core/app.js
    build/javascript/controllers/render_controller.js
    build/oneapply/core/app_init.js
    build/oneapply/controllers/feed_controller.js
    build/oneapply/core/index.js
)
: > app/php/src/views/oneapply/script.js
for js in "${JS_FILES[@]}"; do
    if [ -f "$js" ]; then
        cat "$js" >> app/php/src/views/oneapply/index.js
        printf '\n' >> app/php/src/views/oneapply/index.js
    fi
done
echo "[SUCCESS] Frontend assets built."
