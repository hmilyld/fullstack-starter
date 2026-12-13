"""审计日志的行为：业务失败必须记 fail，而不是只看 HTTP 状态。"""

import uuid


def _unique(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


async def test_failed_write_is_audited_as_fail(client, admin_headers) -> None:
    """业务失败是 200 + code:-1，审计必须记 fail 而不是 success。"""
    username = _unique("auditfail")
    created = await client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "username": username,
            "name": "审计失败",
            "email": f"{username}@example.com",
            "roleId": "user",
            "password": "123456",
        },
    )
    assert created.json()["code"] == 0

    duplicate = await client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "username": username,
            "name": "重复用户",
            "email": f"{username}@example.com",
            "roleId": "user",
            "password": "123456",
        },
    )
    assert duplicate.json()["code"] == -1

    logs = await client.get(
        "/api/audit-logs",
        params={"action": "POST /api/users", "status": "fail", "pageSize": 100},
        headers=admin_headers,
    )
    data = logs.json()["data"]
    assert data["total"] >= 1
    assert all(entry["status"] == "fail" for entry in data["list"])
