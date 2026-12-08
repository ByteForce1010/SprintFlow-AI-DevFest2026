"""MySQL access layer (connection pool + parameterized query helpers)."""
from __future__ import annotations

import os
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

import mysql.connector
from mysql.connector import pooling
from dotenv import load_dotenv

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

DB_CONFIG = {
    "host": os.getenv("DB_HOST", "127.0.0.1"),
    "port": int(os.getenv("DB_PORT", "3306")),
    "user": os.getenv("DB_USER", "root"),
    "password": os.getenv("DB_PASSWORD", ""),
    "database": os.getenv("DB_NAME", "sprintflow_db"),
    "charset": "utf8mb4",
    "collation": "utf8mb4_unicode_ci",
    "autocommit": False,
}

DB_SOCKET = os.getenv("DB_SOCKET")
if DB_SOCKET:
    DB_CONFIG.pop("host", None)
    DB_CONFIG.pop("port", None)
    DB_CONFIG["unix_socket"] = DB_SOCKET

DB_SSL = (
    os.getenv("DB_SSL", "").strip().lower() in ("1", "true", "yes")
    or DB_CONFIG.get("host", "").endswith(".tidbcloud.com")
)
if DB_SSL and not DB_SOCKET:
    import certifi

    DB_CONFIG["ssl_ca"] = os.getenv("DB_SSL_CA") or certifi.where()
    DB_CONFIG["ssl_verify_cert"] = True
    DB_CONFIG["ssl_verify_identity"] = True
    DB_CONFIG["use_pure"] = True

_pool: pooling.MySQLConnectionPool | None = None


def _get_pool() -> pooling.MySQLConnectionPool:
    global _pool
    if _pool is None:
        _pool = pooling.MySQLConnectionPool(pool_name="sprintflow", pool_size=8, **DB_CONFIG)
    return _pool


def get_db_connection():
    """Returns a pooled connection (call .close() to return it to the pool)."""
    conn = _get_pool().get_connection()
    conn.ping(reconnect=True, attempts=3, delay=1)
    return conn


@contextmanager
def transaction() -> Iterator[Any]:
    """Yields a dictionary cursor inside a transaction; commits on success, rolls back on error."""
    conn = get_db_connection()
    cur = conn.cursor(dictionary=True)
    try:
        yield cur
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()
        conn.close()


def fetch_all(sql: str, params: tuple | list = ()) -> list[dict]:
    conn = get_db_connection()
    cur = conn.cursor(dictionary=True)
    try:
        cur.execute(sql, tuple(params))
        return list(cur.fetchall())
    finally:
        cur.close()
        conn.close()


def fetch_one(sql: str, params: tuple | list = ()) -> dict | None:
    rows = fetch_all(sql, params)
    return rows[0] if rows else None


def execute(sql: str, params: tuple | list = ()) -> int:
    """Executes a write statement and returns lastrowid (or affected row count)."""
    with transaction() as cur:
        cur.execute(sql, tuple(params))
        return cur.lastrowid or cur.rowcount
