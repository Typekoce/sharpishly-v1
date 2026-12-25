.PHONY: help ssl-check ssl-fix mail-check api smoke worker-email

DOMAIN ?= sharpishly.mooo.com
BASE_URL ?= http://sharpishly2.test

help:
	@grep -E '^[a-zA-Z0-9_-]+:.*##' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "}; {printf "  %-14s %s\n", $$1, $$2}'

ssl-check: ## Check pre-SSL readiness (read-only)
	@DOMAIN="$(DOMAIN)" ./scripts/pre_ssl_check.sh

ssl-fix: ## Run pre-SSL check with safe auto-fixes
	@DOMAIN="$(DOMAIN)" ./scripts/pre_ssl_check.sh --fix

mail-check: ## Verify gpg-agent, pass, and himalaya
	@./scripts/check_mail_env.sh

api: ## Run FastAPI/uvicorn dev server on 127.0.0.1:8000
	@./scripts/run_api.sh

smoke: ## Run endpoint smoke tests against BASE_URL
	@BASE_URL="$(BASE_URL)" ./scripts/test_endpoints.sh

worker-email: ## Run one lock-guarded email/alert queue pass
	@./scripts/email_worker.sh
