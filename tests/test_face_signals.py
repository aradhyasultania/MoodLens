"""Tests for in-browser face signals handled on the server."""

import pytest

from moodlens_simplified import app
from src.core.face_signals import (
    InvalidFaceSignals,
    build_reflection,
    clean_face_signals,
    to_face_data,
)

SAD_FACE = {"sad": 0.7, "neutral": 0.2, "happy": 0.05, "angry": 0.05}
NEUTRAL_FACE = {"neutral": 0.85, "sad": 0.1, "happy": 0.05}
HAPPY_INITIAL = {"energy_level": "high", "thoughts": "flowing", "physical": "relaxed", "feeling_like": "laughing"}


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def test_clean_normalizes_and_ignores_unknown_labels():
    cleaned = clean_face_signals({"sad": 2 / 10, "happy": 2 / 10, "contempt": 0.6})
    assert cleaned == {"sad": 0.5, "happy": 0.5}


@pytest.mark.parametrize("raw", [[1], {"sad": "high"}, {"sad": 1.5}, {"sad": -0.1}, {"sad": True}])
def test_clean_rejects_bad_values(raw):
    with pytest.raises(InvalidFaceSignals):
        clean_face_signals(raw)


def test_clean_empty_or_zero_is_none():
    assert clean_face_signals(None) is None
    assert clean_face_signals({"sad": 0}) is None


def test_face_data_maps_to_moods():
    data = to_face_data(clean_face_signals(SAD_FACE))
    assert data["actionable_category"] == "sad"


def test_reflection_flags_mismatch():
    reflection = build_reflection(clean_face_signals(SAD_FACE), "happy", "Happy/Energized")
    assert reflection["summary"].startswith("Your face looked mostly sad")
    assert reflection["matches"] is False
    assert "happy" in reflection["reflection_prompt"]


def test_reflection_neutral_face_with_strong_feeling():
    reflection = build_reflection(clean_face_signals(NEUTRAL_FACE), "anxious", "Anxious/Worried")
    assert "neutral" in reflection["reflection_prompt"]


def test_reflection_matches_without_prompt():
    reflection = build_reflection(clean_face_signals(SAD_FACE), "sad", "Sad/Down")
    assert reflection["matches"] is True
    assert reflection["reflection_prompt"] is None


def test_analyze_with_face_signals(client):
    resp = client.post("/api/analyze", json={
        "initial_responses": HAPPY_INITIAL,
        "journaling_responses": {"happy_1": "I'm happy and grateful today"},
        "face_signals": SAD_FACE,
    })
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["analysis_details"]["face_analyzed"] is True
    reflection = data["face_reflection"]
    assert reflection["expressions"][0]["label"] == "sad"
    assert reflection["reflection_prompt"]


def test_analyze_without_face_has_no_reflection(client):
    data = client.post("/api/analyze", json={"initial_responses": HAPPY_INITIAL}).get_json()
    assert data["face_reflection"] is None
    assert data["analysis_details"]["face_analyzed"] is False


def test_analyze_rejects_bad_face_signals(client):
    resp = client.post("/api/analyze", json={"face_signals": {"sad": "very"}})
    assert resp.status_code == 400


def test_face_script_is_served(client):
    resp = client.get("/static/js/face-analyzer.js")
    assert resp.status_code == 200
    assert b"MoodLensFace" in resp.data
