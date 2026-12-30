"""Tabs open quickly because browsers can keep pages and files between visits."""

import re

import pytest

import moodlens_simplified

TABS = ["/", "/check-in", "/words", "/history", "/results"]


@pytest.fixture
def client():
    return moodlens_simplified.app.test_client()


@pytest.mark.parametrize("path", TABS)
def test_released_pages_and_their_files_can_be_kept(client, monkeypatch, path):
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef")
    page = client.get(path)
    assert page.headers["Cache-Control"] == "public, max-age=300"
    assert "Set-Cookie" not in page.headers  # a kept page must be the same for everyone
    files = re.findall(r'(?:src|href)="(/static/(?:js|css)/[^"]+)"', page.text)
    assert files and all(f.endswith("?v=0123456789ab") for f in files)


def test_font_keeps_the_address_the_styles_use(client, monkeypatch):
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef")
    assert '"/static/fonts/familjen-grotesk.woff2"' in client.get("/").text


def test_answers_are_never_kept(client, monkeypatch):
    monkeypatch.setenv("VERCEL_GIT_COMMIT_SHA", "0123456789abcdef")
    assert "Vercel-CDN-Cache-Control" not in client.get("/api/questions").headers


def test_nothing_is_kept_while_developing(client, monkeypatch):
    monkeypatch.delenv("VERCEL_GIT_COMMIT_SHA", raising=False)
    page = client.get("/")
    assert "Cache-Control" not in page.headers
    assert "?v=" not in "".join(re.findall(r'src="/static/[^"]+"', page.text))


def test_word_tiles_stay_under_the_tab_bar_when_the_page_changes(client):
    # A named tile is drawn on top of everything during a page change.
    assert "view-transition-name" not in client.get("/static/js/words-page.js").text
    named = re.findall(r"^(.*)\{ view-transition-name", client.get("/static/css/words.css").text, re.M)
    assert named == [".gliding .tile "]
