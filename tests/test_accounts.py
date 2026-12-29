"""Accounts are optional: off without settings, and never started with a secret key."""

import pytest

from moodlens_simplified import app

PAGES = ("/", "/check-in", "/history", "/results", "/account")


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY", raising=False)
    return app.test_client()


def test_accounts_off_without_settings(client):
    for path in PAGES:
        page = client.get(path).get_data(as_text=True)
        assert "window.MOODLENS_ACCOUNTS = null" in page
        assert ">Account</a>" not in page
    home = client.get("/").get_data(as_text=True)
    assert "There’s no account" in home
    assert 'id="signInSheet"' not in client.get("/check-in").get_data(as_text=True)


def test_accounts_on(client, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co/")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_abc")
    for path in PAGES:
        page = client.get(path).get_data(as_text=True)
        assert '"url": "https://example.supabase.co"' in page
        assert ">Account</a>" in page
    home = client.get("/").get_data(as_text=True)
    assert "There’s no account" not in home
    assert "Your account never includes what you write" in home
    check_in = client.get("/check-in").get_data(as_text=True)
    assert 'id="signInSheet"' in check_in
    assert "Continue without signing in" in check_in


@pytest.mark.parametrize("key", ["sb_secret_abc", "eyJhbGciOi.service.role"])
def test_secret_key_is_never_sent_to_the_browser(client, monkeypatch, key):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", key)
    page = client.get("/account").get_data(as_text=True)
    assert key not in page
    assert "window.MOODLENS_ACCOUNTS = null" in page


def test_privacy_page_is_public_and_linked(client, monkeypatch):
    assert 'href="/privacy"' in client.get("/").get_data(as_text=True)
    page = client.get("/privacy")
    assert page.status_code == 200
    assert "mailto:" not in page.get_data(as_text=True)
    monkeypatch.setenv("CONTACT_EMAIL", "hello@example.com")
    assert "mailto:hello@example.com" in client.get("/privacy").get_data(as_text=True)


def test_privacy_page_explains_health_information(client):
    assert 'href="/privacy#health-data"' in client.get("/").get_data(as_text=True)
    assert 'id="health-data"' in client.get("/privacy").get_data(as_text=True)


def test_security_headers(client, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_abc")
    headers = client.get("/").headers
    assert "frame-ancestors 'none'" in headers["Content-Security-Policy"]
    assert "https://example.supabase.co" in headers["Content-Security-Policy"]
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert "camera=(self)" in headers["Permissions-Policy"]


def test_sign_in_library_is_served(client):
    assert client.get("/static/js/vendor/supabase-2.121.0.js").status_code == 200
