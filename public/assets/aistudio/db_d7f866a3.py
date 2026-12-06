"""Database helper for MediTrace (MySQL).  Edit the password below."""
import os
import mysql.connector

CONFIG = dict(
    host=os.environ.get("MEDITRACE_HOST", "localhost"),
    user=os.environ.get("MEDITRACE_USER", "root"),
    password=os.environ.get("MEDITRACE_PASSWORD", "Ayan123"),   # <-- change this
    database="meditrace",
)


def get_connection():
    return mysql.connector.connect(**CONFIG)


def query(sql, params=None):
    """Run a SELECT. Returns (column_names, rows)."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(sql, params or ())
        cols = [d[0] for d in cur.description]
        rows = cur.fetchall()
        return cols, rows
    finally:
        conn.close()


def execute(sql, params=None):
    """Run INSERT/UPDATE/DELETE and commit. Returns last inserted id."""
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(sql, params or ())
        conn.commit()
        return cur.lastrowid
    finally:
        conn.close()


if __name__ == "__main__":
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("SHOW TABLES")
    print("Tables:", [t[0] for t in cur.fetchall()])
    cur.execute("SELECT COUNT(*) FROM patient")
    print("Patients:", cur.fetchone()[0])
    conn.close()
