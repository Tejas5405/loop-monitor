"""Authentication tests."""


def test_register(client):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "newuser@example.com", "password": "securepass123", "full_name": "New User"},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["email"] == "newuser@example.com"
    assert data["id"] is not None


def test_register_duplicate_email(client, test_user):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "user@example.com", "password": "securepass123"},
    )
    assert resp.status_code == 400, resp.text


def test_login_success(client, test_user):
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "user@example.com", "password": "securepass123"},
    )
    assert resp.status_code == 200, resp.text
    assert "access_token" in resp.json()


def test_login_wrong_password(client, test_user):
    resp = client.post(
        "/api/v1/auth/login",
        json={"email": "user@example.com", "password": "wrongpassword"},
    )
    assert resp.status_code == 401, resp.text


def test_password_is_hashed(session, test_user):
    from app.models.db import User

    user = session.get(User, test_user.id)
    assert user.hashed_password != "securepass123"
