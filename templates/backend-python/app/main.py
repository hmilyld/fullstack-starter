import asyncio
import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from importlib.metadata import PackageNotFoundError
from importlib.metadata import version as package_version
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from app.ai_model.router import router as ai_model_router
from app.ai_model.service import init_default_presets
from app.audit.router import router as audit_router
from app.auth.router import router as auth_router
from app.core.app_state import get_app_state
from app.core.audit import AuditMiddleware
from app.core.config import get_settings
from app.core.database import async_session
from app.core.exceptions import (
    AppError,
    AuthError,
    ForbiddenError,
    ServiceUnavailableError,
)
from app.core.i18n import localize_message
from app.core.schemas import ApiResponse
from app.core.seed import seed_data
from app.core.validation import describe_validation_errors
from app.dashboard.router import router as dashboard_router
from app.data_management.middleware import DataOperationMiddleware
from app.data_management.router import router as data_management_router
from app.data_management.service import clear_stale_temp_files
from app.menu.router import router as menu_router
from app.menu.service import sync_menu_catalog
from app.permission.router import router as permissions_router
from app.permission.service import sync_catalog
from app.public.router import router as public_router
from app.role.router import router as roles_router
from app.system.router import router as system_router
from app.user.router import router as users_router

settings = get_settings()
logger = logging.getLogger(__name__)

BACKEND_ROOT = Path(__file__).resolve().parent.parent


def _app_version() -> str:
    """版本只从安装元数据读取，避免与 pyproject.toml 各写一份。"""
    try:
        return package_version("backend")
    except PackageNotFoundError:
        return "0.0.0"


def run_migrations() -> None:
    """启动时把数据库升到最新版本。结构变更只通过 Alembic 迁移进行。"""
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "migrations"))
    command.upgrade(config, "head")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    clear_stale_temp_files()
    # Alembic 的 env.py 内部用 asyncio.run，必须放到独立线程里执行。
    await asyncio.to_thread(run_migrations)
    async with async_session() as session:
        try:
            await seed_data(session, with_demo_users=settings.seed_demo_data)
            await sync_catalog(session)
            await sync_menu_catalog(session)
            await get_app_state(session)
            await init_default_presets(session)
            await session.commit()
        except IntegrityError:
            logger.exception("启动种子/目录同步失败，服务继续启动")
            await session.rollback()
    yield


app = FastAPI(
    title="管理系统 API",
    version=_app_version(),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Import-Job-Token"],
    expose_headers=["X-Export-Password", "Content-Disposition"],
)

app.add_middleware(AuditMiddleware)
app.add_middleware(DataOperationMiddleware)

app.include_router(auth_router, prefix="/api")
app.include_router(users_router, prefix="/api")
app.include_router(roles_router, prefix="/api")
app.include_router(permissions_router, prefix="/api")
app.include_router(menu_router, prefix="/api")
app.include_router(system_router, prefix="/api")
app.include_router(dashboard_router, prefix="/api")
app.include_router(ai_model_router, prefix="/api")
app.include_router(audit_router, prefix="/api")
app.include_router(data_management_router, prefix="/api")
app.include_router(public_router, prefix="/api")


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    # 字段级中文提示，与 Java 的 Bean Validation 文案保持一致
    messages = [
        localize_message(text, request)
        for text in describe_validation_errors(exc.errors(), request.url.path)
    ]
    return JSONResponse(
        status_code=422,
        content=ApiResponse(
            code=-1,
            message="; ".join(messages),
        ).model_dump(),
    )


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    """业务失败：HTTP 200 + code -1，data 为 null。"""
    return JSONResponse(
        status_code=exc.status_code,
        content=ApiResponse(
            code=-1,
            message=localize_message(exc.message, request),
        ).model_dump(),
    )


@app.exception_handler(AuthError)
async def auth_error_handler(request: Request, exc: AuthError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=ApiResponse(
            code=-1,
            message=localize_message(exc.message, request),
        ).model_dump(),
    )


@app.exception_handler(ForbiddenError)
async def forbidden_error_handler(request: Request, exc: ForbiddenError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=ApiResponse(
            code=-1,
            message=localize_message(exc.message, request),
        ).model_dump(),
    )


@app.exception_handler(ServiceUnavailableError)
async def unavailable_error_handler(
    request: Request, exc: ServiceUnavailableError
) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=ApiResponse(
            code=-1,
            message=localize_message(exc.message, request),
        ).model_dump(),
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(
    request: Request, exc: HTTPException
) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content=ApiResponse(
            code=-1,
            message=localize_message(str(exc.detail), request),
        ).model_dump(),
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(
    request: Request, exc: Exception
) -> JSONResponse:
    logger.exception("未处理异常: %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content=ApiResponse(
            code=-1,
            message=localize_message("服务器内部错误", request),
        ).model_dump(),
    )
