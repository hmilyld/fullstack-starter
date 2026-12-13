"""完整数据导出：SQLite 快照 + 加密 ZIP。"""

import hashlib
import json
import secrets
import sqlite3
from collections.abc import Iterator
from datetime import UTC, datetime
from pathlib import Path

import pyzipper

from app.core.config import get_settings
from app.data_management.constants import (
    APP_VERSION,
    BACKEND_TYPE,
    DATA_ENTRIES,
    DATABASE_TABLES,
    FORMAT_VERSION,
    PASSWORD_ALPHABET,
    SCHEMA_VERSION,
    database_path,
)


def generate_password(length: int = 24) -> str:
    return "".join(secrets.choice(PASSWORD_ALPHABET) for _ in range(length))

def _json_line(row: sqlite3.Row, columns: list[str]) -> bytes:
    data = {column: row[column] for column in columns}
    return (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")

def _write_entry(
    archive: pyzipper.AESZipFile,
    name: str,
    chunks: Iterator[bytes],
) -> tuple[str, int]:
    digest = hashlib.sha256()
    size = 0
    with archive.open(name, "w") as target:
        for chunk in chunks:
            target.write(chunk)
            digest.update(chunk)
            size += len(chunk)
    return digest.hexdigest(), size

def create_export_archive() -> tuple[str, str]:
    settings = get_settings()
    temp_dir = Path(settings.data_tmp_dir)
    temp_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    snapshot_path = temp_dir / f"snapshot-{stamp}-{secrets.token_hex(4)}.db"
    archive_path = temp_dir / f"fullstack-export-{stamp}-{secrets.token_hex(4)}.zip"
    password = generate_password()

    source = sqlite3.connect(database_path())
    target = sqlite3.connect(snapshot_path)
    try:
        source.backup(target)
    finally:
        target.close()
        source.close()

    checksums: dict[str, str] = {}
    sizes: dict[str, int] = {}
    row_counts: dict[str, int] = {}
    try:
        snapshot = sqlite3.connect(snapshot_path)
        snapshot.row_factory = sqlite3.Row
        try:
            schema_rows = snapshot.execute(
                "SELECT name, sql FROM sqlite_master "
                "WHERE type = 'table' AND name IN ({}) ORDER BY name".format(
                    ",".join("?" for _ in DATABASE_TABLES)
                ),
                DATABASE_TABLES,
            ).fetchall()
            schema_sql = "\n\n".join(
                f"-- {row['name']}\n{row['sql']};" for row in schema_rows if row["sql"]
            )

            with pyzipper.AESZipFile(
                archive_path,
                "w",
                compression=pyzipper.ZIP_DEFLATED,
                encryption=pyzipper.WZ_AES,
            ) as archive:
                archive.setpassword(password.encode("utf-8"))

                checksums["schema.sql"], sizes["schema.sql"] = _write_entry(
                    archive,
                    "schema.sql",
                    iter([(schema_sql + "\n").encode("utf-8")]),
                )

                for table in DATABASE_TABLES:
                    cursor = snapshot.execute(f'SELECT * FROM "{table}"')
                    columns = [column[0] for column in cursor.description]
                    row_count = 0

                    def rows(
                        _cursor: sqlite3.Cursor = cursor,
                        _columns: list[str] = columns,
                    ) -> Iterator[bytes]:
                        nonlocal row_count
                        for row in _cursor:
                            row_count += 1
                            yield _json_line(row, _columns)

                    entry = f"data/{table}.jsonl"
                    checksums[entry], sizes[entry] = _write_entry(archive, entry, rows())
                    row_counts[table] = row_count

                manifest = {
                    "formatVersion": FORMAT_VERSION,
                    "schemaVersion": SCHEMA_VERSION,
                    "appVersion": APP_VERSION,
                    "backendType": BACKEND_TYPE,
                    "exportedAt": datetime.now(UTC).isoformat(),
                    "tables": {
                        table: {
                            "entry": f"data/{table}.jsonl",
                            "rows": row_counts[table],
                            "columns": [
                                item[1]
                                for item in snapshot.execute(
                                    f'PRAGMA table_info("{table}")'
                                ).fetchall()
                            ],
                        }
                        for table in DATABASE_TABLES
                    },
                    "checksums": checksums,
                }
                manifest_bytes = (
                    json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
                ).encode("utf-8")
                checksums["manifest.json"], sizes["manifest.json"] = _write_entry(
                    archive, "manifest.json", iter([manifest_bytes])
                )

                checksum_text = "".join(
                    f"{checksums[name]}  {name}\n"
                    for name in ["schema.sql", *DATA_ENTRIES, "manifest.json"]
                ).encode("utf-8")
                _write_entry(archive, "checksums.sha256", iter([checksum_text]))
        finally:
            snapshot.close()
    except Exception:
        archive_path.unlink(missing_ok=True)
        raise
    finally:
        snapshot_path.unlink(missing_ok=True)

    return str(archive_path), password
