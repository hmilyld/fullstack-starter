"""完整数据导入：校验归档后在单个事务内恢复。"""

import hashlib
import json
import secrets
import sqlite3
from pathlib import Path

import pyzipper

from app.core.config import get_settings
from app.data_management.constants import (
    APP_VERSION,
    BACKEND_TYPE,
    DATA_ENTRIES,
    DATABASE_TABLES,
    FORMAT_VERSION,
    REQUIRED_ENTRIES,
    SCHEMA_VERSION,
    database_path,
)


def _archive_checksums(archive: pyzipper.AESZipFile) -> dict[str, str]:
    result: dict[str, str] = {}
    with archive.open("checksums.sha256") as stream:
        for raw_line in stream:
            line = raw_line.decode("utf-8").strip()
            if not line:
                continue
            digest, name = line.split("  ", 1)
            result[name] = digest
    return result

def _verify_archive(
    archive: pyzipper.AESZipFile,
) -> tuple[dict, dict[str, tuple[str, int]]]:
    names = archive.namelist()
    if len(names) != len(set(names)):
        raise ValueError("压缩包包含重复文件")
    if set(names) != REQUIRED_ENTRIES:
        raise ValueError("压缩包结构不完整或包含未知文件")
    if any(name.startswith("/") or ".." in Path(name).parts for name in names):
        raise ValueError("压缩包包含非法路径")
    total_uncompressed = sum(item.file_size for item in archive.infolist())
    if total_uncompressed > get_settings().max_import_size_bytes * 10:
        raise ValueError("压缩包解压后超过允许大小")

    with archive.open("manifest.json") as stream:
        manifest = json.load(stream)
    if manifest.get("formatVersion") != FORMAT_VERSION:
        raise ValueError("导出格式版本不兼容")
    if manifest.get("schemaVersion") != SCHEMA_VERSION:
        raise ValueError("数据库结构版本不兼容")
    if manifest.get("appVersion") != APP_VERSION:
        raise ValueError("应用版本不兼容")
    if manifest.get("backendType") != BACKEND_TYPE:
        raise ValueError("导出文件来自其他后端实现")

    declared = _archive_checksums(archive)
    expected_entries = {"schema.sql", *DATA_ENTRIES, "manifest.json"}
    if set(declared) != expected_entries:
        raise ValueError("校验和文件不完整")

    actual: dict[str, tuple[str, int]] = {}
    total_read = 0
    read_limit = get_settings().max_import_size_bytes * 10
    for name in ["schema.sql", *DATA_ENTRIES, "manifest.json"]:
        digest = hashlib.sha256()
        size = 0
        with archive.open(name) as stream:
            while chunk := stream.read(1024 * 1024):
                total_read += len(chunk)
                if total_read > read_limit:
                    raise ValueError("压缩包解压后超过允许大小")
                digest.update(chunk)
                size += len(chunk)
        value = digest.hexdigest()
        if declared.get(name) != value:
            raise ValueError(f"文件校验失败: {name}")
        actual[name] = (value, size)

    tables = manifest.get("tables")
    if not isinstance(tables, dict) or set(tables) != set(DATABASE_TABLES):
        raise ValueError("数据表清单不完整")
    return manifest, actual

def _validate_columns(connection: sqlite3.Connection, manifest: dict) -> dict[str, list[str]]:
    result: dict[str, list[str]] = {}
    for table in DATABASE_TABLES:
        current = [
            row[1] for row in connection.execute(f'PRAGMA table_info("{table}")').fetchall()
        ]
        exported = manifest["tables"][table].get("columns", [])
        if current != exported:
            raise ValueError(f"数据表结构不一致: {table}")
        if any(not column.replace("_", "").isalnum() for column in current):
            raise ValueError(f"数据表列名非法: {table}")
        result[table] = current
    return result

def restore_archive(archive_path: str, password: str) -> None:
    db_path = database_path()
    archive = pyzipper.AESZipFile(archive_path)
    archive.setpassword(password.encode("utf-8"))
    try:
        manifest, _ = _verify_archive(archive)
    except RuntimeError as exc:
        archive.close()
        raise ValueError("压缩包密码错误") from exc
    except (KeyError, json.JSONDecodeError) as exc:
        archive.close()
        raise ValueError("压缩包内容无效") from exc
    except Exception:
        archive.close()
        raise

    connection = sqlite3.connect(db_path, timeout=60)
    try:
        connection.execute("PRAGMA foreign_keys = OFF")
        connection.execute("BEGIN IMMEDIATE")
        columns = _validate_columns(connection, manifest)

        for table in reversed(DATABASE_TABLES):
            connection.execute(f'DELETE FROM "{table}"')
            try:
                connection.execute("DELETE FROM sqlite_sequence WHERE name = ?", (table,))
            except sqlite3.OperationalError:
                # SQLite creates sqlite_sequence only when AUTOINCREMENT is used.
                pass

        for table in DATABASE_TABLES:
            entry = manifest["tables"][table]["entry"]
            expected_rows = int(manifest["tables"][table]["rows"])
            insert_sql = (
                f'INSERT INTO "{table}" ('
                + ",".join(f'"{column}"' for column in columns[table])
                + ") VALUES ("
                + ",".join("?" for _ in columns[table])
                + ")"
            )
            rows: list[tuple] = []
            row_count = 0
            with archive.open(entry) as stream:
                for raw_line in stream:
                    if not raw_line.strip():
                        continue
                    record = json.loads(raw_line)
                    if set(record) != set(columns[table]):
                        raise ValueError(f"数据字段不一致: {table}")
                    rows.append(tuple(record[column] for column in columns[table]))
                    row_count += 1
                    if len(rows) >= 1000:
                        connection.executemany(insert_sql, rows)
                        rows.clear()
            if rows:
                connection.executemany(insert_sql, rows)
            if row_count != expected_rows:
                raise ValueError(f"数据行数不一致: {table}")

        admin = connection.execute(
            """
            SELECT users.id
            FROM users
            JOIN roles ON roles.id = users.role_id
            WHERE users.role_id = 'admin'
              AND roles.id = 'admin'
              AND users.password_hash LIKE '$2%'
            LIMIT 1
            """
        ).fetchone()
        if admin is None:
            raise ValueError("导入包中缺少有效管理员账号")

        epoch = secrets.token_urlsafe(32)
        updated = connection.execute(
            "UPDATE app_state SET session_epoch = ?, menu_layout_version = 1 WHERE id = 1",
            (epoch,),
        ).rowcount
        if updated != 1:
            raise RuntimeError("更新应用状态失败")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()
        archive.close()
