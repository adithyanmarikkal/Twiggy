
from fastapi.testclient import TestClient


def test_registration_and_login(client: TestClient):
    email = "phase1e-test@example.com"
    password = "TestPassword123"

    registration = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": "Phase One Test",
            "city": "Thrissur",
            "diet": "veg",
            "allergens": [],
            "default_budget": 500,
        },
    )

    assert registration.status_code == 201
    assert "hashed_password" not in registration.json()

    login = client.post(
        "/api/auth/login",
        json={
            "email": email,
            "password": password,
        },
    )

    assert login.status_code == 200
    assert "access_token" in login.json()


def test_duplicate_registration(client: TestClient):
    email = "duplicate-test@example.com"

    payload = {
        "email": email,
        "password": "TestPassword123",
        "full_name": "Duplicate Test",
    }

    first = client.post("/api/auth/register", json=payload)
    second = client.post("/api/auth/register", json=payload)

    assert first.status_code == 201
    assert second.status_code == 409


def test_me_requires_authentication(client: TestClient):
    response = client.get("/api/auth/me")

    assert response.status_code == 401
