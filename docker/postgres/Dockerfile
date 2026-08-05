FROM postgres:18.4-alpine3.24

# Refresh Alpine packages that may have been patched after the upstream
# PostgreSQL image was published. PostgreSQL and its entrypoint remain upstream.
RUN apk upgrade --no-cache
