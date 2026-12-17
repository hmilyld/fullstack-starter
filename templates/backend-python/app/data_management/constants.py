"""数据管理共享常量与数据库路径。"""

import string

from app.core.database import engine

FORMAT_VERSION = 1
SCHEMA_VERSION = 2
APP_VERSION = "2.0.7"
BACKEND_TYPE = "python"

DATABASE_TABLES = [
    "menu_groups",
    "permissions",
    "menu_items",
    "roles",
    "role_permissions",
    "users",
    "system_config",
    "ai_models",
    "ai_model_presets",
    "audit_logs",
]
DATA_ENTRIES = [f"data/{table}.jsonl" for table in DATABASE_TABLES]
REQUIRED_ENTRIES = {
    "manifest.json",
    "schema.sql",
    "checksums.sha256",
    *DATA_ENTRIES,
}
PASSWORD_ALPHABET = string.ascii_letters + string.digits + "!@#$%^&*"

def database_path() -> str:
    database = engine.url.database
    if not database:
        raise RuntimeError("无法确定 SQLite 数据库路径")
    return database
