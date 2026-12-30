"""The word library, naming a feeling yourself, and the optional AI step."""

import json
import shutil
import subprocess

import pytest

from moodlens_simplified import app
from src.core import word_suggestions
from src.core.emotion_words import EMOTION_WORDS
from src.core.safety import CRISIS_PHRASES, IMMINENT_CUES, crisis_level
from src.core.word_library import LIBRARY, MOOD_SHAPES, WORDS, mood_for_word


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("CLOUDFLARE_ACCOUNT_ID", raising=False)
    monkeypatch.delenv("CLOUDFLARE_API_TOKEN", raising=False)
    word_suggestions._calls.clear()
    return app.test_client()


@pytest.fixture
def ai(client, monkeypatch):
    """AI switched on, with the model's reply chosen by the test."""
    monkeypatch.setenv("CLOUDFLARE_ACCOUNT_ID", "account")
    monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "token")

    def reply_with(reply):
        text = reply if isinstance(reply, str) else json.dumps(reply)
        monkeypatch.setattr(word_suggestions, "chat", lambda system, user: text)
    return reply_with


def ask(client, word="stressed", note="I miss my sister and our kitchen"):
    return client.post("/api/suggest-words", json={"word": word, "note": note})


def test_every_word_has_a_complete_card():
    assert len(WORDS) == len(LIBRARY["emotions"]) == 65
    for word, entry in WORDS.items():
        assert entry["mood"] in MOOD_SHAPES
        assert entry["hint"] and entry["example"] and len(entry["shape"]) == 4
        card = entry["card"]
        near = [n["word"] for n in card["near"]]
        assert near and word not in near and set(near) <= set(WORDS)
        assert card["definition"] and card["body"] and card["fact"] and len(card["situations"]) == 2
        assert len(card["actions"]) == 2
        assert all(a["title"] and a["steps"] for a in card["actions"])
        assert all(s["title"] and s["url"].startswith("https://") for s in [card["factSource"], *(a["source"] for a in card["actions"])])


def test_home_page_counts_the_words_on_the_words_page(client):
    assert f"Look up {len(WORDS)} feelings" in client.get("/").get_data(as_text=True)


def test_library_agrees_with_the_word_ladder():
    for mood, items in EMOTION_WORDS.items():
        assert all(mood_for_word(item["word"]) == mood for item in items)
        for item in items:
            assert item["example"] in WORDS[item["word"]]["card"]["situations"]


@pytest.mark.parametrize("path", ["/name", "/words", "/lesson", "/wellbeing", "/account"])
def test_pages_load(client, path):
    page = client.get(path)
    assert page.status_code == 200
    # Emergency services come first in the help sheet.
    text = page.get_data(as_text=True)
    assert text.index("tel:911") < text.index("tel:988")


def test_ai_is_hidden_and_off_without_settings(client):
    for path in ("/check-in", "/name"):
        page = client.get(path).get_data(as_text=True)
        assert 'data-ai=""' in page and 'id="aiAsk"' not in page
    assert "Let AI read what you write" not in client.get("/account").get_data(as_text=True)
    assert ask(client).status_code == 503


def test_suggestions_keep_only_library_words_backed_by_the_note(client, ai):
    good = {"word": "Homesick", "quote": "I miss my sister", "reason": "You wrote about missing home."}
    ai({"risk": "none", "suggestions": [
        good,
        {**good, "word": "melancholic"},
        {**good, "word": "lonely", "quote": "not in the note"},
        {**good, "word": "sad", "reason": "You are sad."},
        {**good, "word": "stressed"},
        "junk",
    ]})
    data = ask(client).get_json()
    assert data == {"risk": "none", "suggestions": [{**good, "word": "homesick"}]}


def test_ai_can_raise_a_flag_but_not_clear_one(client, ai, monkeypatch):
    ai({"risk": "concern", "suggestions": []})
    assert ask(client).get_json()["risk"] == "crisis"

    def must_not_run(system, user):
        raise AssertionError("a flagged note was sent to the model")
    ai({"risk": "none", "suggestions": []})
    monkeypatch.setattr(word_suggestions, "chat", must_not_run)
    assert ask(client, note="I want to die").get_json() == {"risk": "crisis", "suggestions": []}
    assert ask(client, note="I have pills and I want to die tonight").get_json()["risk"] == "imminent"


@pytest.mark.parametrize("reply", ["", "sorry", "{}", '{"risk": "none"}', '{"risk": "maybe", "suggestions": []}'])
def test_unreadable_ai_reply_is_an_error_not_a_guess(client, ai, reply):
    ai(reply)
    assert ask(client).status_code == 503


def test_suggestions_check_input_and_limit_calls(client, ai):
    ai({"risk": "none", "suggestions": []})
    assert ask(client, word="").status_code == 400
    assert ask(client, note="x" * 10002).status_code == 400
    codes = [ask(client).status_code for _ in range(word_suggestions.LIMIT + 1)]
    assert codes == [200] * word_suggestions.LIMIT + [429]


CRISIS_CASES = [
    "I want to die", "i don’t  want to\tbe here anymore", "I want to die tonight", "I can't go on\nbut dinner was ok",
    "I have a plan and I want to end it all", "this exam is killing me", "I jumped for joy today", "", "suicidal",
]


def test_browser_and_server_agree_on_crisis_language():
    node = shutil.which("node")
    if not node:
        pytest.skip("Node isn't installed")
    script = (
        "const {create} = require('./public/static/js/crisis-check.js');"
        f"const check = create({json.dumps({'phrases': CRISIS_PHRASES, 'cues': IMMINENT_CUES})});"
        f"console.log(JSON.stringify({json.dumps(CRISIS_CASES)}.map(check)));"
    )
    result = subprocess.run([node, "-e", script], capture_output=True, text=True, check=True, cwd=app.root_path)
    expected = [crisis_level([text]) for text in CRISIS_CASES]
    assert json.loads(result.stdout) == expected
    assert expected[:3] == ["crisis", "crisis", "imminent"]
    assert expected[5:8] == ["none"] * 3
