from app.core.seed import DEMO_PASSWORD, seed_users


def test_demo_seed_matches_the_documented_accounts() -> None:
    users = seed_users(with_demo_users=True)

    assert [data["username"] for data, _ in users] == [
        "admin",
        "zhangsan",
        "lisi",
        "wangwu",
        "zhaoliu",
    ]
    assert all(password == DEMO_PASSWORD for _, password in users)
    assert DEMO_PASSWORD == "123456"


def test_production_seed_creates_only_admin_with_a_random_password() -> None:
    users = seed_users(with_demo_users=False)

    assert len(users) == 1
    data, password = users[0]
    assert data["username"] == "admin"
    assert data["role_id"] == "admin"
    assert password != DEMO_PASSWORD
    assert len(password) >= 12
