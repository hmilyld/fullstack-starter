"""仪表盘：统计与近期活动。

三项指标是脚手架占位数据，接入真实业务后替换为实际查询。
"""

import random
from datetime import date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.audit.models import AuditLog
from app.dashboard.schemas import (
    ActivityItem,
    DashboardStats,
    DashboardTrendOut,
    TrendPointOut,
)
from app.user.models import User


async def get_stats(db: AsyncSession) -> DashboardStats:
    total_users = (await db.execute(select(func.count(User.id)))).scalar() or 0
    return DashboardStats(
        totalUsers=total_users,
        activeNow=random.randint(10, 100),
        revenue=f"¥{random.randint(10000, 100000):,}",
        growth=f"+{random.randint(5, 30)}%",
    )


async def get_trend(db: AsyncSession, days: int = 7) -> DashboardTrendOut:
    """近 N 天（含今天）的操作趋势，按天聚合 success/failed，空白天补 0。"""
    today = date.today()
    start = today - timedelta(days=days - 1)
    rows = await db.execute(
        select(AuditLog.created_at, AuditLog.status).where(
            AuditLog.created_at >= datetime.combine(start, time.min)
        )
    )

    buckets: dict[date, dict[str, int]] = {
        start + timedelta(days=index): {"success": 0, "failed": 0} for index in range(days)
    }
    for created_at, status in rows:
        day = created_at.date() if isinstance(created_at, datetime) else created_at
        bucket = buckets.get(day)
        if bucket is None:
            continue
        bucket["success" if status == "success" else "failed"] += 1

    return DashboardTrendOut(
        points=[
            TrendPointOut(date=day.isoformat(), success=counts["success"], failed=counts["failed"])
            for day, counts in buckets.items()
        ]
    )


def get_activity() -> list[ActivityItem]:
    return [
        ActivityItem(user="张三", action="创建了新项目", time="2 分钟前"),
        ActivityItem(user="李四", action="更新了账户设置", time="15 分钟前"),
        ActivityItem(user="王五", action="上传了 3 个文件", time="1 小时前"),
        ActivityItem(user="赵六", action="发表了评论", time="2 小时前"),
        ActivityItem(user="孙七", action="完成了新手引导", time="5 小时前"),
    ]
