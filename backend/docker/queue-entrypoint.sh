#!/bin/bash

cd /var/www/html

# Wait for vendor directory (backend should install it)
echo "Waiting for vendor directory..."
while [ ! -d "vendor" ]; do
    echo "Vendor not ready, waiting..."
    sleep 5
done

# Wait for database
echo "Waiting for database..."
while ! php artisan migrate:status > /dev/null 2>&1; do
    echo "Database not ready, waiting..."
    sleep 5
done

# This container runs from the same image as the web backend but is a
# separate container instance — storage/framework/{views,cache,sessions}
# are gitignored and not guaranteed to exist here even though the backend
# container has them. Laravel's built-in Notification MailMessage format
# (used for security alert emails) renders through the framework's own
# Blade templates and fails without a valid, existing cache path.
mkdir -p storage/framework/views storage/framework/cache storage/framework/sessions storage/logs

echo "Starting queue worker..."
exec php artisan queue:work --sleep=3 --tries=3 --max-time=3600
