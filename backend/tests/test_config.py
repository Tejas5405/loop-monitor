"""Configuration / production security settings tests."""

import pytest
from app.core.config import Settings
from pydantic import ValidationError


def _settings(**overrides) -> Settings:
    data = {
        "secret_key": "s" * 32,
        "database_url": "postgresql://user:pass@localhost:5432/pulse",
        "cors_origins": "https://app.example.com",
    }
    data.update(overrides)
    return Settings(**data)


def test_production_rejects_short_secret():
    with pytest.raises(ValidationError, match="at least 32 characters"):
        _settings(environment="production", secret_key="too-short")


def test_production_rejects_known_insecure_secret():
    with pytest.raises(ValidationError, match="insecure"):
        _settings(environment="production", secret_key="test-secret-key-do-not-use-in-production")


def test_production_requires_postgres():
    with pytest.raises(ValidationError, match="PostgreSQL"):
        _settings(environment="production", database_url="sqlite:///./pulse.db")


def test_production_requires_explicit_cors():
    with pytest.raises(ValidationError, match="CORS_ORIGINS"):
        _settings(environment="production", cors_origins="   ")


def test_production_accepts_strong_secure_configuration():
    settings = _settings(environment="production")
    assert settings.secret_key == "s" * 32
    assert settings.cors_origin_list == ["https://app.example.com"]


def test_development_allows_local_defaults():
    settings = Settings(secret_key="dev", database_url="sqlite:///./pulse.db")
    assert settings.cors_origin_list == ["http://localhost:5173", "http://127.0.0.1:5173"]