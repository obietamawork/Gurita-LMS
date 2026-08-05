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

echo "Starting queue worker..."
exec php artisan queue:work --sleep=3 --tries=3 --max-time=3600
