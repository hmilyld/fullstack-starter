"""导入期间冻结普通请求：返回 503，但放行导入状态查询。"""

import re
from typing import Any

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import get_settings
from app.core.i18n import localize_message
from app.core.schemas import ApiResponse
from app.data_management.state import data_operation_state

IMPORT_STATUS_PATH = re.compile(r"^/api/data/import/[^/]+$")


def _cors_headers(request: Request) -> dict[str, str]:
    """本中间件在 CORSMiddleware 之外，503 需要自己补跨域头，否则前端只看到网络错误。"""
    origin = request.headers.get("origin")
    if not origin or origin not in get_settings().cors_origins:
        return {}
    return {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Credentials": "true",
        "Vary": "Origin",
    }


class DataOperationMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Any):
        if (
            data_operation_state.frozen
            and request.method != "OPTIONS"
            and not IMPORT_STATUS_PATH.fullmatch(request.url.path)
        ):
            return JSONResponse(
                status_code=503,
                content=ApiResponse(
                    code=-1,
                    message=localize_message("系统正在导入数据，请稍后重试", request),
                ).model_dump(),
                headers=_cors_headers(request),
            )
        return await call_next(request)
