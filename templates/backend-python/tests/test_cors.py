"""跨域配置：三个开发前端端口以及 127.0.0.1 等价来源都应被允许。"""

from httpx import AsyncClient

ORIGINS = [
    *(f"http://localhost:{port}" for port in (5173, 5174, 5175)),
    *(f"http://127.0.0.1:{port}" for port in (5173, 5174, 5175)),
]


async def test_every_frontend_origin_is_allowed(client: AsyncClient) -> None:
    for origin in ORIGINS:
        response = await client.get("/api/public/config", headers={"Origin": origin})
        assert response.status_code == 200, origin
        assert response.headers.get("access-control-allow-origin") == origin


async def test_preflight_allows_configured_origin(client: AsyncClient) -> None:
    response = await client.options(
        "/api/auth/login",
        headers={
            "Origin": "http://localhost:5174",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5174"
    assert response.headers.get("access-control-allow-credentials") == "true"


async def test_unknown_origin_gets_no_cors_headers(client: AsyncClient) -> None:
    response = await client.get(
        "/api/public/config", headers={"Origin": "http://evil.example"}
    )
    assert "access-control-allow-origin" not in response.headers


async def test_frozen_import_503_keeps_cors_headers(client: AsyncClient) -> None:
    """导入冻结期的 503 也要带跨域头，否则浏览器读不到提示。"""
    from app.data_management.state import data_operation_state

    data_operation_state.frozen = True
    try:
        response = await client.get(
            "/api/users", headers={"Origin": "http://localhost:5173"}
        )
    finally:
        data_operation_state.frozen = False

    assert response.status_code == 503
    assert (
        response.headers.get("access-control-allow-origin")
        == "http://localhost:5173"
    )
