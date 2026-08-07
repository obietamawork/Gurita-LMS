#!/bin/bash
set -e

cd /var/www/html

# Fail before boot if a required secret/connection setting is absent. Values
# come from the runtime environment or a mounted local .env; they are never
# generated from public example credentials.
require_value() {
    local name="$1"
    if [ -z "${!name:-}" ]; then
        echo "ERROR: ${name} is required." >&2
        exit 1
    fi
}

require_production_secret() {
    local name="$1"
    local value="${!name:-}"
    require_value "$name"
    case "$value" in
        CHANGE_*|GENERATE_*|YOUR_*|*example.com*|*example.sch.id*)
            echo "ERROR: ${name} still contains a public placeholder." >&2
            exit 1
            ;;
    esac
}

require_value APP_KEY
require_value JWT_SECRET
require_value DB_HOST
require_value DB_DATABASE
require_value DB_USERNAME
require_value DB_PASSWORD
require_value DB_ADMIN_USERNAME
require_value DB_ADMIN_PASSWORD
require_value REDIS_PASSWORD

if [ "${APP_ENV:-production}" = "production" ]; then
    require_production_secret APP_KEY
    require_production_secret JWT_SECRET
    require_production_secret DB_PASSWORD
    require_production_secret DB_ADMIN_PASSWORD
    require_production_secret REDIS_PASSWORD

    if [ "${MAIL_MAILER:-log}" = "smtp" ]; then
        require_production_secret MAIL_HOST
        require_production_secret MAIL_USERNAME
        require_production_secret MAIL_PASSWORD
        require_production_secret MAIL_FROM_ADDRESS
    fi

    if [ "${MAIL_MAILER:-log}" = "resend" ]; then
        require_production_secret RESEND_KEY
        require_production_secret MAIL_FROM_ADDRESS
    fi

    if [ "${AI_ENABLED:-false}" = "true" ]; then
        require_production_secret OPENROUTER_API_KEY
    fi
fi

# Install composer dependencies if vendor doesn't exist
if [ ! -d "vendor" ] || [ ! -f "vendor/autoload.php" ]; then
    echo "Installing Composer dependencies..."
    if [ "${APP_ENV:-production}" = "production" ]; then
        composer install --no-interaction --no-dev --optimize-autoloader --no-progress
    else
        composer install --no-interaction --optimize-autoloader --no-progress
    fi
fi

# Wait for database to be ready using pg_isready or simple connection test.
# Connects as the admin role: gurita_app (DB_USERNAME) may not exist yet on
# first boot - the migration below is what creates it (ASVS V16.4.2).
echo "Waiting for database connection..."
max_attempts=30
attempt=0
while [ $attempt -lt $max_attempts ]; do
    if php -r "try { new PDO('pgsql:host=${DB_HOST};port=${DB_PORT:-5432};dbname=${DB_DATABASE}', '${DB_ADMIN_USERNAME}', '${DB_ADMIN_PASSWORD}'); echo 'ok'; } catch(Exception \$e) { exit(1); }" 2>/dev/null; then
        echo "Database is ready!"
        break
    fi
    echo "Database not ready, waiting... (attempt $((attempt+1))/$max_attempts)"
    sleep 2
    attempt=$((attempt+1))
done

# Run migrations via the admin (superuser) connection: schema/role DDL
# needs elevated privileges the app's own runtime role (DB_USERNAME,
# gurita_app) deliberately does not have (ASVS V16.4.2).
echo "Running migrations..."
php artisan migrate --force --database=pgsql_admin

# Create storage link. If a regular directory exists at public/storage, replace it
# because uploaded files are written to storage/app/public and would otherwise 404.
if [ -e "public/storage" ] && [ ! -L "public/storage" ]; then
    echo "Replacing invalid public/storage directory with storage link..."
    rm -rf public/storage
fi

if [ ! -e "public/storage" ]; then
    echo "Creating storage link..."
    php artisan storage:link || true
fi

# This is an API-only app with no resources/views of its own, but Laravel's
# built-in Notification MailMessage format (used for e.g. security alert
# emails) still renders through the framework's own Blade templates, which
# requires storage/framework/{views,cache,sessions} to exist and be
# writable. These are gitignored and not guaranteed to survive an image
# rebuild, so create them unconditionally on every boot.
mkdir -p storage/framework/views storage/framework/cache storage/framework/sessions storage/logs

# Clear and cache config for production. There is no resources/views
# directory in this API-only app, so view:cache is skipped (it would fail
# clearing a view path that doesn't exist).
if [ "$APP_ENV" = "production" ]; then
    php artisan config:cache
    php artisan route:cache
fi

# Set permissions
chown -R www-data:www-data /var/www/html/storage
chmod -R 775 /var/www/html/storage

echo "Starting PHP-FPM..."
exec php-fpm
