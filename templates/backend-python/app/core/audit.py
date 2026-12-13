"""审计中间件与客户端 IP 解析。

认证接口（`/api/auth/*`）由业务显式记录，这里按配置排除。
"""

import json
from typing import Any

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

from app.audit.service import record
from app.core.config import get_settings
from app.core.security import decode_access_token

WRITE_METHODS = ("POST", "PUT", "DELETE", "PATCH")


def get_client_ip(req: Request) -> str:
    """获取客户端真实 IP。

    优先读取 nginx 写入的 X-Real-IP（由 $remote_addr 覆盖写入，不可伪造），
    其次取 X-Forwarded-For 的第一跳，最后回退到连接方地址。
    """
    real_ip = req.headers.get("X-Real-IP")
    if real_ip and real_ip.lower() != "unknown":
        return real_ip
    forwarded = req.headers.get("X-Forwarded-For")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first and first.lower() != "unknown":
            return first
    return req.client.host if req.client else "unknown"


def resolve_user_id(request: Request) -> int | None:
    """从请求中解析用户 ID，不校验用户是否存在，失败返回 None。"""
    auth = request.headers.get("Authorization")
    if not auth or not auth.lower().startswith("bearer "):
        return None
    try:
        payload = decode_access_token(auth[7:])
        user_id = payload.get("sub")
        return int(user_id) if user_id is not None else None
    except Exception:
        return None


def _is_excluded(path: str) -> bool:
    for prefix in get_settings().audit_exclude_paths:
        if path == prefix or path.startswith(prefix.rstrip("/") + "/"):
            return True
    return False


async def _inspect_json_response(response: Any) -> tuple[Any, int | None]:
    """读出 JSON 响应体里的 ``code``，并在需要时重建响应。

    业务失败是 200 + ``code: -1``，只看 HTTP 状态会把失败记成成功。
    只处理写请求的 JSON 响应；文件下载等流式响应原样返回。
    """
    content_type = response.headers.get("content-type", "")
    if not content_type.startswith("application/json"):
        return response, None

    body = b"".join([chunk async for chunk in response.body_iterator])
    code: int | None = None
    try:
        payload = json.loads(body)
        if isinstance(payload, dict):
            code = payload.get("code")
    except (json.JSONDecodeError, UnicodeDecodeError):
        code = None

    headers = {key: value for key, value in response.headers.items() if key.lower() != "content-length"}
    rebuilt = Response(
        content=body,
        status_code=response.status_code,
        headers=headers,
        media_type=response.media_type,
    )
    rebuilt.background = response.background
    return rebuilt, code


class AuditMiddleware(BaseHTTPMiddleware):
    """拦截写请求与 403 响应并记录审计日志。"""

    async def dispatch(self, request: Request, call_next: Any):
        response = await call_next(request)
        is_write = request.method in WRITE_METHODS
        is_denied = response.status_code == 403
        if not is_write and not is_denied:
            return response

        path = request.url.path
        if not path.startswith("/api/") or _is_excluded(path):
            return response

        status = "permission_denied"
        if not is_denied:
            response, code = await _inspect_json_response(response)
            status = "success" if code in (0, None) else "fail"

        await record(
            action=f"{request.method} {path}",
            ip=get_client_ip(request),
            status=status,
            user_id=resolve_user_id(request),
        )
        return response
