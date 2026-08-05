#!/usr/bin/env bash
set -Eeuo pipefail

ENV_FILE="${1:-.env.production}"
COMPOSE_FILE="${2:-docker-compose.prod.yml}"
ERRORS=0

fail() {
    printf 'ERROR: %s\n' "$1" >&2
    ERRORS=$((ERRORS + 1))
}

read_value() {
    local key="$1"
    awk -v key="$key" '
        index($0, key "=") == 1 {
            sub(/^[^=]*=/, "")
            gsub(/\r$/, "")
            gsub(/^"|"$/, "")
            print
            exit
        }
    ' "$ENV_FILE"
}

require_value() {
    local key="$1"
    local value
    value="$(read_value "$key")"
    if [ -z "$value" ]; then
        fail "${key} is empty or missing in ${ENV_FILE}."
        return
    fi
    case "$value" in
        CHANGE_*|GENERATE_*|YOUR_*|*example.com*|*example.sch.id*)
            fail "${key} still contains a public placeholder."
            ;;
    esac
}

if [ ! -f "$ENV_FILE" ]; then
    printf 'ERROR: production environment file not found: %s\n' "$ENV_FILE" >&2
    exit 1
fi

if [ ! -f "$COMPOSE_FILE" ]; then
    printf 'ERROR: compose file not found: %s\n' "$COMPOSE_FILE" >&2
    exit 1
fi

for key in APP_DOMAIN LETSENCRYPT_EMAIL APP_KEY JWT_SECRET DB_PASSWORD REDIS_PASSWORD; do
    require_value "$key"
done

if [ "$(read_value APP_DOMAIN)" != "gurita.online" ]; then
    fail "APP_DOMAIN must be gurita.online for this deployment."
fi

if [ "$(read_value APP_ENV)" != "production" ]; then
    fail "APP_ENV must be production."
fi

if [ "$(read_value APP_DEBUG)" != "false" ]; then
    fail "APP_DEBUG must be false."
fi

if [ "$(read_value IDS_RESEARCH_MODE)" != "false" ] || \
   [ "$(read_value IDS_RESEARCH_ABLATION_ENABLED)" != "false" ]; then
    fail "Research mode and ablation must remain disabled on the LMS VPS."
fi

if [ "$(read_value MAIL_MAILER)" = "smtp" ]; then
    for key in MAIL_HOST MAIL_USERNAME MAIL_PASSWORD MAIL_FROM_ADDRESS; do
        require_value "$key"
    done
fi

if [ "$(read_value AI_ENABLED)" = "true" ]; then
    require_value OPENROUTER_API_KEY
fi

if command -v stat >/dev/null 2>&1; then
    mode="$(stat -c '%a' "$ENV_FILE" 2>/dev/null || true)"
    if [ -n "$mode" ] && [ "${mode: -2}" != "00" ]; then
        fail "${ENV_FILE} must not be readable or writable by group/others (use chmod 600)."
    fi
fi

if command -v git >/dev/null 2>&1 && ! git check-ignore -q "$ENV_FILE"; then
    fail "${ENV_FILE} is not ignored by Git."
fi

if [ "$ERRORS" -ne 0 ]; then
    printf 'Preflight failed with %d error(s).\n' "$ERRORS" >&2
    exit 1
fi

export GURITA_ENV_FILE="$ENV_FILE"
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" config --quiet
printf 'Production preflight passed for https://gurita.online.\n'
