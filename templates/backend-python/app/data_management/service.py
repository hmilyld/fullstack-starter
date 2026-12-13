"""数据管理对外入口：导出、导入与临时文件清理。"""

import shutil
from pathlib import Path

from app.core.config import get_settings
from app.data_management.export import create_export_archive
from app.data_management.restore import restore_archive


def remove_file(path: str) -> None:
    Path(path).unlink(missing_ok=True)


def clear_stale_temp_files() -> None:
    temp_dir = Path(get_settings().data_tmp_dir)
    if not temp_dir.exists():
        return
    for item in temp_dir.iterdir():
        if item.is_file() and item.name.startswith(("snapshot-", "upload-", "fullstack-export-")):
            item.unlink(missing_ok=True)
        elif item.is_dir() and item.name.startswith("import-"):
            shutil.rmtree(item, ignore_errors=True)


__all__ = [
    "clear_stale_temp_files",
    "create_export_archive",
    "remove_file",
    "restore_archive",
]
