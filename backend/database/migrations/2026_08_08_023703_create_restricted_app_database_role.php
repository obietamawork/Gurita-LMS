<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * ASVS V16.4.2: the app's runtime DB connection (gurita_admin) is the
 * Postgres cluster superuser (POSTGRES_USER in docker-compose.yml), so it
 * bypasses every GRANT/REVOKE check - a compromised app credential (e.g.
 * via SQL injection) could read, alter, or erase anything, audit logs
 * included. This creates a separate, non-superuser role (gurita_app) for
 * normal request handling: full CRUD on business data in `public`, but
 * only SELECT/INSERT on the `audit` schema, so it cannot rewrite or erase
 * audit trail rows even if fully compromised. gurita_admin is kept only
 * for migrations and the log-retention command (both operator-triggered,
 * not reachable from untrusted HTTP input) via a separate 'pgsql_admin'
 * connection. Must run via that admin connection - role/grant DDL requires
 * elevated privileges gurita_app deliberately won't have.
 */
return new class extends Migration
{
    public function up(): void
    {
        // The app's own runtime connection ('pgsql') already carries the
        // gurita_app password as DB_PASSWORD (DB_APP_PASSWORD only exists
        // as a host-side docker-compose substitution variable feeding that,
        // not as a container env var) - reading it from here guarantees the
        // role's password can never drift from what the app authenticates
        // with.
        $password = (string) config('database.connections.pgsql.password');

        if ($password === '') {
            throw new RuntimeException(
                'DB_PASSWORD must be set before running this migration (creates the restricted gurita_app database role).'
            );
        }

        $escapedPassword = str_replace("'", "''", $password);

        DB::unprepared("
            DO \$\$
            BEGIN
                IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'gurita_app') THEN
                    CREATE ROLE gurita_app LOGIN PASSWORD '{$escapedPassword}';
                ELSE
                    ALTER ROLE gurita_app LOGIN PASSWORD '{$escapedPassword}';
                END IF;
            END
            \$\$;

            GRANT CONNECT ON DATABASE gurita_lms TO gurita_app;
            GRANT USAGE ON SCHEMA public TO gurita_app;
            GRANT USAGE ON SCHEMA audit TO gurita_app;

            -- Existing tables/sequences at the time this migration runs.
            GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gurita_app;
            GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO gurita_app;
            GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA audit TO gurita_app;
            GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA audit TO gurita_app;

            -- Future tables/sequences created by migrations (which run as
            -- gurita_admin) get the same split automatically.
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA public
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO gurita_app;
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA public
                GRANT USAGE, SELECT ON SEQUENCES TO gurita_app;
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA audit
                GRANT SELECT, INSERT ON TABLES TO gurita_app;
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA audit
                GRANT USAGE, SELECT ON SEQUENCES TO gurita_app;
        ");
    }

    public function down(): void
    {
        DB::unprepared("
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA public
                REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLES FROM gurita_app;
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA public
                REVOKE USAGE, SELECT ON SEQUENCES FROM gurita_app;
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA audit
                REVOKE SELECT, INSERT ON TABLES FROM gurita_app;
            ALTER DEFAULT PRIVILEGES FOR ROLE gurita_admin IN SCHEMA audit
                REVOKE USAGE, SELECT ON SEQUENCES FROM gurita_app;

            REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM gurita_app;
            REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA audit FROM gurita_app;
            REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM gurita_app;
            REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA audit FROM gurita_app;
            REVOKE USAGE ON SCHEMA public FROM gurita_app;
            REVOKE USAGE ON SCHEMA audit FROM gurita_app;
            REVOKE CONNECT ON DATABASE gurita_lms FROM gurita_app;

            DROP ROLE IF EXISTS gurita_app;
        ");
    }
};
