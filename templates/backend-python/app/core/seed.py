import logging
import secrets

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.catalogs.permissions import MENU_PERMISSIONS, OPERATION_PERMISSIONS
from app.core.security import hash_password
from app.permission.models import Permission
from app.role.models import Role, RolePermission
from app.user.models import User

logger = logging.getLogger(__name__)

# 演示账号统一使用这个口令；README 与 notes 都按它写，改动要同步
DEMO_PASSWORD = "123456"

_ADMIN_USER = {
    "username": "admin",
    "name": "管理员",
    "email": "admin@example.com",
    "role_id": "admin",
}

_DEMO_USERS = [
    _ADMIN_USER,
    {"username": "zhangsan", "name": "张三", "email": "zhangsan@example.com", "role_id": "user"},
    {"username": "lisi", "name": "李四", "email": "lisi@example.com", "role_id": "user"},
    {"username": "wangwu", "name": "王五", "email": "wangwu@example.com", "role_id": "user"},
    {"username": "zhaoliu", "name": "赵六", "email": "zhaoliu@example.com", "role_id": "user"},
]


def seed_users(*, with_demo_users: bool) -> list[tuple[dict[str, object], str]]:
    """返回要创建的 (用户字段, 明文口令)。

    开发（with_demo_users=True）创建 README 里的演示账号；生产只创建 admin，
    口令随机生成，避免生成的项目带着已知口令上线。
    """
    if with_demo_users:
        return [(dict(user), DEMO_PASSWORD) for user in _DEMO_USERS]
    return [(dict(_ADMIN_USER), secrets.token_urlsafe(12))]


async def seed_data(db: AsyncSession, *, with_demo_users: bool = True) -> None:
    result = await db.execute(select(User).limit(1))
    if result.scalar_one_or_none() is not None:
        return

    # 检查权限是否已存在，避免重复插入
    perm_result = await db.execute(select(Permission).limit(1))
    if perm_result.scalar_one_or_none() is not None:
        return

    # 权限列表来自 app.catalogs.permissions 统一目录
    for perm in MENU_PERMISSIONS + OPERATION_PERMISSIONS:
        db.add(Permission(**perm))

    all_permission_codes = [p["code"] for p in MENU_PERMISSIONS + OPERATION_PERMISSIONS]

    roles = [
        {
            "id": "admin",
            "name": "管理员",
            "description": "拥有系统所有权限",
            "is_preset": True,
            "permissions": all_permission_codes,
        },
        {
            "id": "user",
            "name": "普通用户",
            "description": "拥有基本的查看权限",
            "is_preset": True,
            "permissions": ["dashboard", "users", "settings"],
        },
        {
            "id": "pending_review",
            "name": "待审核",
            "description": "注册后等待管理员审核",
            "is_preset": True,
            "permissions": [],
        },
    ]

    for role_data in roles:
        permissions = role_data.pop("permissions")
        role = Role(**role_data)
        db.add(role)
        for perm_code in permissions:
            db.add(RolePermission(role_id=role.id, permission_code=perm_code))

    for user_data, password in seed_users(with_demo_users=with_demo_users):
        db.add(User(**user_data, password_hash=hash_password(password)))
        if password != DEMO_PASSWORD:
            logger.warning(
                "已创建管理员 admin，初始密码: %s（仅显示一次，请登录后立即修改）", password
            )

    await db.flush()
