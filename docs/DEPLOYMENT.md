# VPS Deployment Guide

## Status and Scope

`docker-compose.prod.yml` is the production-oriented single-VPS stack. It
removes source bind mounts and Mailpit, keeps PostgreSQL/Redis/AI private,
persists database/cache/uploads/TLS data, adds restart policies, and terminates
HTTPS with Traefik.

The current production identity is `https://gurita.online`; its DNS `A` record
must resolve to `72.61.141.148`. The target host is Ubuntu 24.04 LTS with 2
vCPU, 8 GB RAM, 100 GB storage, and 8 TB transfer. This is a reasonable starting
size for normal LMS use. Research harnesses, bulk IDS experiments, and local
model inference do not run on this host.

This makes the repository deployable, not automatically production-validated.
The first deployment must still prove DNS, TLS, backups, restore, email,
monitoring, and school operating procedures.

## VPS Prerequisites

- Ubuntu 24.04 LTS with current Docker Engine and Compose plugin installed from
  Docker's official repository.
- 2 vCPU and 8 GB RAM are the supported initial LMS-only target. Move to 4 vCPU
  when measured CPU saturation or queue delay shows the need; research runs
  require separate capacity.
- DNS `A`/`AAAA` record for the LMS domain pointing to the VPS.
- Inbound ports 22 (restricted), 80, and 443 only. Never expose 2375, 5432,
  6379, 8000, 8001, or 8025 publicly.
- A non-root deployment account with controlled Docker access. Treat Docker
  access as root-equivalent.
- SSH public-key authentication, a tested second session, and then disabled
  password/root login. Restrict port 22 to trusted source IPs when practical.

Do not install a hosting control panel or Docker Manager for this stack. The
Compose file is the operational source of truth and avoids an extra privileged
management surface. A provider malware add-on is optional defense in depth,
not a replacement for patching, upload validation, and backups.

## Prepare Secrets

Create the local production file on the VPS:

```bash
cp .env.production.example .env.production
chmod 600 .env.production
```

Replace every placeholder. Generate independent random values; never copy
development credentials.

```bash
openssl rand -base64 32
openssl rand -hex 32
```

Generate a Laravel key without writing it to source:

```bash
docker run --rm php:8.5-cli-alpine php -r \
  "echo 'base64:'.base64_encode(random_bytes(32)).PHP_EOL;"
```

Required values include `APP_DOMAIN`, `LETSENCRYPT_EMAIL`, `APP_KEY`,
`JWT_SECRET`, `DB_PASSWORD`, `REDIS_PASSWORD`, mail credentials, and the
optional OpenRouter key. `LETSENCRYPT_EMAIL` must be a real monitored mailbox.
AI is disabled in the example and should only be enabled after a fresh
OpenRouter key has been stored. Keep `APP_DEBUG=false`,
`IDS_RESEARCH_MODE=false`, and all research ablation switches disabled.

Run the fail-closed preflight before building. It rejects placeholders, unsafe
environment-file permissions, a wrong domain, enabled research switches, and
AI without a provider key:

```bash
bash scripts/production-preflight.sh
```

## Validate and Deploy

```bash
docker compose --env-file .env.production \
  -f docker-compose.prod.yml config --quiet

docker compose --env-file .env.production \
  -f docker-compose.prod.yml build --pull

docker compose --env-file .env.production \
  -f docker-compose.prod.yml up -d

docker compose --env-file .env.production \
  -f docker-compose.prod.yml ps
```

The backend entrypoint runs non-destructive migrations. For first-time
reference data, run the production-safe seeder and create the initial admin
interactively:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec backend php artisan db:seed --force

docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec backend php artisan app:create-admin
```

Production seeding skips demo users. Never use the development account
passwords online.

## Verify the Release

```bash
curl -fsS "https://${APP_DOMAIN}/"
curl -fsS "https://${APP_DOMAIN}/api/health"
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=200
```

Also verify:

- certificate chain and automatic renewal;
- exact-origin CORS and production CSP;
- required admin/auditor 2FA enrollment and optional teacher enrollment (as of
  2026-08-07, the production auditor account has not completed 2FA setup —
  read-only dashboard access works, but resolve/mitigate/block actions are
  blocked until it's finished; this is the app correctly enforcing policy,
  not a bug, but blocks real auditor use until whoever holds that account
  finishes setup);
- role denial paths;
- upload/download persistence after container recreation;
- queue and scheduler activity;
- real SMTP delivery;
- IDS alert, action-log, and export workflows;
- no public database, Redis, AI, Mailpit, or Traefik dashboard endpoint.

The `egress` network gives only the backend, queue, scheduler, and AI service
outbound NAT needed for SMTP/OpenRouter. It publishes no ports. Destination
allowlisting, if required by school policy, must be enforced by the VPS
firewall or an outbound proxy.

## Backup and Restore

Create a one-off database backup outside the repository:

```bash
install -d -m 700 /srv/gurita-backups
docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec -T postgres pg_dump -U gurita_admin -Fc gurita_lms \
  > /srv/gurita-backups/gurita-$(date +%F-%H%M%S).dump
sha256sum /srv/gurita-backups/gurita-*.dump
```

For an ongoing schedule, use `scripts/vps-backup.sh` (same commands, plus a
`.sha256` file per dump and retention pruning) via cron from the deployment
directory:

```bash
chmod +x scripts/vps-backup.sh
sudo crontab -u deploy -e
# Add: 0 2 * * * cd /opt/gurita-lms && ./scripts/vps-backup.sh >> /var/log/gurita-backup.log 2>&1
```

Back up the `backend_public_storage` and `traefik_letsencrypt` volumes using an
operator-approved encrypted method. Test restore into a separate staging
environment before calling backups operational. Never test restore over the
only production database.

## Update and Rollback

Before an update, take and verify a backup. Then:

```bash
git pull --ff-only
docker compose --env-file .env.production -f docker-compose.prod.yml build --pull
docker compose --env-file .env.production -f docker-compose.prod.yml up -d
```

Keep the previous Git revision and image IDs until smoke checks and migrations
are verified. Application rollback does not automatically reverse database
migrations; use a tested forward fix or a verified full restore.

## Operations

- Apply host and Docker security updates promptly.
- Monitor disk, memory, container health, certificate renewal, queue failures,
  5xx rates, authentication anomalies, IDS volume, and backup freshness.
- Run dependency/SBOM/image scanning at least monthly and before releases.
- Review audit retention with school privacy policy before enabling deletion.
- Use SSH or a secured Docker context for remote administration; never expose
  an unauthenticated Docker TCP socket.
- Revoke and rotate a credential immediately if it appears in logs, Git,
  screenshots, or support messages.
- Build images on the VPS for the first deployment. Once releases are stable,
  CI may build signed images and the VPS can pull them; never run frontend
  development tooling or IDS research workloads in production.
