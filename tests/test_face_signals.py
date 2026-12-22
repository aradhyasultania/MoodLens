"""Tests for in-browser face signals handled on the server."""

import pytest

from moodlens_simplified import app
from src.core.face_signals import (
    InvalidFaceSignals,
    build_reflection,
    clean_face_signals,
    to_face_data,
)

SMILE = {"smile": 0.8, "brows_raised": 0.1, "brows_lowered": 0.0}
LOWERED_BROWS = {"smile": 0.0, "brows_raised": 0.0, "brows_lowered": 0.4}
STILL = {"smile": 0.05, "brows_raised": 0.1, "brows_lowered": 0.02}
HAPPY_INITIAL = {"energy_level": "high", "thoughts": "flowing", "physical": "relaxed", "feeling_like": "laughing"}


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def test_clean_ignores_unknown_cues():
    assert clean_face_signals({"smile": 0.2, "angry": 0.6}) == {"smile": 0.2}
    assert clean_face_signals({"angry": 0.6}) is None
    assert clean_face_signals(None) is None


@pytest.mark.parametrize("raw", [[1], {"smile": "high"}, {"smile": 1.5}, {"smile": -0.1}, {"smile": True}])
def test_clean_rejects_bad_values(raw):
    with pytest.raises(InvalidFaceSignals):
        clean_face_signals(raw)


def test_only_clear_cues_are_compared_with_the_students_word():
    assert to_face_data(SMILE)["actionable_category"] == "happy"
    assert to_face_data(LOWERED_BROWS)["actionable_category"] == "frustrated"
    assert to_face_data(STILL)["actionable_category"] is None
    assert to_face_data({"brows_raised": 0.9})["actionable_category"] is None


@pytest.mark.parametrize("face, emotion, name, words", [
    (SMILE, "sad", "Sad/Down", "smiling"),
    (LOWERED_BROWS, "calm", "Calm/Peaceful", "eyebrows were pulled down"),
    (STILL, "anxious", "Anxious/Worried", "fairly still"),
])
def test_reflection_asks_when_face_and_words_differ(face, emotion, name, words):
    reflection = build_reflection(face, emotion, name)
    assert reflection["matches"] is False
    assert words in reflection["reflection_prompt"]


@pytest.mark.parametrize("face, emotion, name", [
    (SMILE, "happy", "Happy/Energized"), (STILL, "calm", "Calm/Peaceful"),
    (LOWERED_BROWS, "frustrated", "Frustrated/Angry"),
])
def test_reflection_has_no_prompt_when_they_fit(face, emotion, name):
    assert build_reflection(face, emotion, name)["reflection_prompt"] is None


def test_reflection_describes_the_face_not_an_emotion():
    summary = build_reflection({"smile": 0.6, "brows_raised": 0.7}, "happy", "Happy/Energized")["summary"]
    assert summary == "The camera picked up a smile and raised eyebrows."


def test_analyze_with_face_signals(client):
    data = client.post("/api/analyze", json={
        "initial_responses": HAPPY_INITIAL, "face_signals": LOWERED_BROWS,
    }).get_json()
    assert data["analysis_details"]["face_analyzed"] is True
    assert data["emotion"] == "happy"
    assert data["face_reflection"]["cues"] == ["brows_lowered"]
    assert data["face_reflection"]["reflection_prompt"]


def test_analyze_without_face_has_no_reflection(client):
    data = client.post("/api/analyze", json={"initial_responses": HAPPY_INITIAL}).get_json()
    assert data["face_reflection"] is None
    assert data["analysis_details"]["face_analyzed"] is False


def test_analyze_rejects_bad_face_signals(client):
    resp = client.post("/api/analyze", json={"face_signals": {"smile": "very"}})
    assert resp.status_code == 400


def test_face_script_is_served(client):
    resp = client.get("/static/js/face-analyzer.js")
    assert resp.status_code == 200
    assert b"MoodLensFace" in resp.data


def test_face_library_stays_on_a_version_without_google_metrics(client):
    assert b"tasks-vision@0.10.35" in client.get("/static/js/face-analyzer.js").data
