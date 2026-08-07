#!/usr/bin/env bash
# Scheduled production database backup. Run from the deployment directory
# (e.g. /opt/gurita-lms) via cron; see docs/DEPLOYMENT.md "Backup and Restore".
set -Eeuo pipefail

ENV_FILE="${1:-.env.production}"
COMPOSE_FILE="${2:-docker-compose.prod.yml}"
BACKUP_DIR="${GURITA_BACKUP_DIR:-/srv/gurita-backups}"
RETENTION_DAYS="${GURITA_BACKUP_RETENTION_DAYS:-14}"

install -d -m 700 "$BACKUP_DIR"

timestamp="$(date +%F-%H%M%S)"
dump_path="$BACKUP_DIR/gurita-$timestamp.dump"

docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" \
    exec -T postgres pg_dump -U gurita_admin -Fc gurita_lms \
    > "$dump_path"

sha256sum "$dump_path" > "$dump_path.sha256"

# Prune backups older than the retention window. Never delete the most
# recent backup even if retention is misconfigured to 0.
find "$BACKUP_DIR" -maxdepth 1 -name 'gurita-*.dump*' -mtime "+$RETENTION_DAYS" -print -delete

echo "Backup written: $dump_path"
