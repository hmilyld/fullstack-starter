"""系统角色 ID 常量。

AGENTS.md 只允许两处按角色名判断（admin 拥有全部权限、非 admin 不得修改或删除
admin 账号）。常量集中在这里，避免每个模块各写一份字符串。
"""

ADMIN_ROLE_ID = "admin"
DEFAULT_ROLE_ID = "user"
