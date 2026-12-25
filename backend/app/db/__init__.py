"""PostgreSQL connection and migrations.

The address comes from DATABASE_URL, or else from the standard PGHOST, PGUSER,
PGPASSWORD and PGDATABASE variables.
"""

import os
from pathlib import Path

import psycopg
from psycopg.rows import dict_row

MIGRATIONS = Path(__file__).parent / "migrations"


def connect():
    """Autocommit; group changes with `with conn.transaction():`."""
    return psycopg.connect(
        os.environ.get("DATABASE_URL", ""), autocommit=True, row_factory=dict_row
    )


def migrate(conn):
    """Apply the SQL files not applied yet, in name order."""
    with conn.transaction():
        # Two processes starting together must not both migrate.
        conn.execute("SELECT pg_advisory_xact_lock(7001)")
        conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)")
        done = {r["name"] for r in conn.execute("SELECT name FROM schema_migrations")}
        for path in sorted(MIGRATIONS.glob("*.sql")):
            if path.name not in done:
                conn.execute(path.read_text(encoding="utf-8"))
                conn.execute("INSERT INTO schema_migrations VALUES (%s)", [path.name])
