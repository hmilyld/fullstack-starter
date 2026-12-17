"""把 Pydantic 校验错误翻译成字段级中文提示。

Java 侧用 Bean Validation + 中文 message；pydantic 默认给英文。这里按「资源 + 字段」
映射成同一套中文，保证同一非法请求在两个后端得到同样的 ``message``。
"""

from collections.abc import Iterable
from typing import Any

GENERIC_MESSAGE = "请求参数校验失败"

# 资源由请求路径推导，字段名在各资源下的中文标签
FIELD_LABELS: dict[str, dict[str, str]] = {
    "auth": {
        "account": "账号",
        "password": "密码",
        "username": "用户名",
        "email": "邮箱",
    },
    "users": {
        "username": "用户名",
        "name": "姓名",
        "email": "邮箱",
        "roleId": "角色ID",
        "password": "密码",
        "userIds": "用户列表",
        "currentPassword": "当前密码",
        "newPassword": "新密码",
    },
    "roles": {"name": "角色名称"},
    "permissions": {"code": "权限编码", "name": "权限名称", "type": "权限类型"},
    "menus": {
        "name": "菜单名称",
        "route": "路由",
        "permissionCode": "权限编码",
        "groupId": "分组",
        "icon": "图标",
        "hidden": "隐藏状态",
    },
    "system": {"defaultLocale": "默认语言"},
    "ai-models": {
        "alias": "别名",
        "modelName": "模型名称",
        "apiKey": "API密钥",
        "apiUrl": "API地址",
        "group": "分组",
    },
}

RESOURCE_PREFIXES: list[tuple[str, str]] = [
    ("/api/auth", "auth"),
    ("/api/users", "users"),
    ("/api/roles", "roles"),
    ("/api/permissions", "permissions"),
    ("/api/menus", "menus"),
    ("/api/system", "system"),
    ("/api/ai-models", "ai-models"),
]


def resource_of(path: str) -> str:
    for prefix, resource in RESOURCE_PREFIXES:
        if path.startswith(prefix):
            return resource
    return ""


def field_label(path: str, field: str) -> str:
    return FIELD_LABELS.get(resource_of(path), {}).get(field, field)


def describe(error: dict[str, Any], path: str) -> str:
    location = [part for part in error.get("loc", ()) if isinstance(part, str) and part != "body"]
    field = location[-1] if location else ""
    label = field_label(path, field)
    kind = str(error.get("type", ""))
    context = error.get("ctx") or {}
    message = str(error.get("msg", ""))

    if kind in {"missing", "string_type", "none_required", "too_short"}:
        return f"{label}不能为空"

    if kind == "string_too_short":
        if field in {"password", "newPassword"} and context.get("min_length") == 6:
            return "密码长度不能少于6位"
        return f"{label}不能为空"

    if kind == "literal_error":
        if field == "defaultLocale":
            return "默认语言必须是 zh-CN 或 en"
        return f"{label}不能为空"

    if kind == "value_error":
        if "valid email address" in message:
            return "邮箱格式不正确"
        prefix = "Value error, "
        if message.startswith(prefix):
            return message[len(prefix) :]
        return GENERIC_MESSAGE

    return GENERIC_MESSAGE


def describe_validation_errors(errors: Iterable[dict[str, Any]], path: str) -> list[str]:
    """返回去重后的字段级中文提示；逐条本地化后再拼接，不能整串当 key 查表。"""
    messages: list[str] = []
    for error in errors:
        text = describe(error, path)
        if text and text not in messages:
            messages.append(text)
    return messages or [GENERIC_MESSAGE]
