"""API tests for the MoodLens Flask app."""

import re
from pathlib import Path

import pytest

from moodlens_simplified import app
from src.core.pattern_tracker import PatternTracker
from src.core.safety import detect_crisis_language

ANXIOUS_INITIAL = {
    "overall": "bad",
    "energy_level": "high",
    "topic": "classes",
    "bad_thought": "go_wrong",
}


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def test_health(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.get_json()["status"] == "healthy"


def test_pages_render(client):
    for path in ("/", "/history", "/results"):
        assert client.get(path).status_code == 200


def test_only_the_guided_check_in_has_an_exit(client):
    # Elsewhere the button did nothing, and it pushed "Get help now" off a phone's screen.
    assert b'id="exitButton"' in client.get("/check-in").data
    assert b'id="exitButton"' not in client.get("/name").data


def test_questions(client):
    data = client.get("/api/questions").get_json()
    assert data["total_questions"] == len(data["questions"]) > 0


def test_journaling_prompts(client):
    resp = client.post("/api/journaling-prompts", json={"responses": ANXIOUS_INITIAL})
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["emotion_category"]
    assert data["total_prompts"] == len(data["journaling_prompts"])


@pytest.mark.parametrize("body", [None, "not json", [1, 2], {"responses": "x"}])
def test_journaling_prompts_rejects_bad_input(client, body):
    if body == "not json":
        resp = client.post("/api/journaling-prompts", data=body, content_type="text/plain")
    else:
        resp = client.post("/api/journaling-prompts", json=body)
    assert resp.status_code == 400
    assert "error" in resp.get_json()


def test_analyze_returns_result_and_check_in(client):
    resp = client.post("/api/analyze", json={
        "initial_responses": ANXIOUS_INITIAL,
        "journaling_responses": {"happened": "I'm so worried and nervous about exams"},
        "client_time": "2026-12-17T21:30:00",
    })
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["emotion"] == "anxious"
    assert data["immediate_actions"]
    assert data["crisis_detected"] is False
    check_in = data["check_in"]
    assert check_in["hour"] == 21
    assert check_in["date"] == "2026-12-17"
    # Journal text must never be stored in the check-in record.
    assert "worried" not in str(check_in)


def test_analyze_rejects_invalid_answer(client):
    resp = client.post("/api/analyze", json={"initial_responses": {"energy_level": "purple"}})
    assert resp.status_code == 400


def test_analyze_rejects_non_text_journal(client):
    resp = client.post("/api/analyze", json={"journaling_responses": {"a": 5}})
    assert resp.status_code == 400


def test_analyze_rejects_oversized_body(client):
    resp = client.post("/api/analyze", json={"journaling_responses": {"a": "x" * 2_000_000}})
    assert resp.status_code == 413


def test_analyze_flags_crisis_language(client):
    resp = client.post("/api/analyze", json={
        "initial_responses": {"bad_thought": "loss"},
        "journaling_responses": {"happened": "Honestly I just want to die"},
    })
    data = resp.get_json()
    assert data["crisis_detected"] is True
    assert any("988" in r["contact"] for r in data["crisis_resources"])


def test_patterns_from_browser_history(client):
    check_ins = []
    for day in range(1, 4):
        result = client.post("/api/analyze", json={
            "initial_responses": ANXIOUS_INITIAL,
            "client_time": f"2026-12-1{day}T09:00:00",
        }).get_json()
        check_ins.append(result["check_in"])

    resp = client.post("/api/patterns", json={
        "check_ins": check_ins, "days": 7, "client_time": "2026-12-14T10:00:00",
    })
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["total_check_ins"] == 3


def test_patterns_skip_malformed_records(client):
    resp = client.post("/api/patterns", json={
        "check_ins": [
            {"emotion": "<script>", "timestamp": "2026-12-17T10:00:00"},
            {"emotion": "sad", "timestamp": "not a date"},
            "junk",
            {"emotion": "sad", "timestamp": "2026-12-17T10:00:00"},
        ],
        "days": 7,
        "client_time": "2026-12-17T12:00:00",
    })
    assert resp.status_code == 200
    assert resp.get_json()["total_check_ins"] == 1


@pytest.mark.parametrize("days", [0, -1, 10_000, "7"])
def test_patterns_rejects_bad_days(client, days):
    resp = client.post("/api/patterns", json={"check_ins": [], "days": days})
    assert resp.status_code == 400


def test_unknown_api_route_returns_json(client):
    resp = client.get("/api/does-not-exist")
    assert resp.status_code == 404
    assert "error" in resp.get_json()


def test_pattern_tracker_does_not_write_files(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    PatternTracker().add_check_in(
        {"emotion": "sad", "emotion_name": "Sad", "confidence": 0.5, "indicators": []}, {}
    )
    assert list(tmp_path.iterdir()) == []


@pytest.mark.parametrize("text,expected", [
    ("I want to kill myself", True),
    ("I've been thinking about self-harm", True),
    ("I can't go on like this", True),
    ("This exam is killing me", False),
    ("I'm tired but okay", False),
])
def test_detect_crisis_language(text, expected):
    assert detect_crisis_language([text]) is expected


def test_vercel_entrypoint_exposes_app():
    import app as entry

    assert entry.app is app


def test_links_shared_before_the_check_in_moved_still_start_one():
    response = app.test_client().get("/?start")
    assert response.status_code == 302
    assert response.headers["Location"] == "/check-in?start"


def test_every_wellbeing_tool_has_its_pop_up(client):
    rows = re.findall(r'data-tool="(\w+)"', client.get("/results").get_data(as_text=True))
    guides = Path(app.root_path, "public/static/js/tools.js").read_text()
    assert len(rows) == 8
    for row in rows:
        assert re.search(rf"^        {row}: \{{$", guides, re.M), row
    # A claim about what helps always comes with where it's from.
    assert guides.count("why: '") == len(re.findall(r"why: '[^']*',\s+source: ", guides))
