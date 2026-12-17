"""Tests for in-browser voice signals handled on the server."""

import pytest

from moodlens_simplified import app
from src.core import voice_signals as voice

USUAL = {"pitch_hz": 180, "pitch_variability_st": 3.0, "loudness_db": -25, "pause_ratio": 0.2, "syllable_rate": 4.0}
LOW_FLAT_SLOW = {"pitch_hz": 160, "pitch_variability_st": 1.5, "loudness_db": -33, "pause_ratio": 0.4, "syllable_rate": 3.0}
HAPPY_INITIAL = {"energy_level": "high", "thoughts": "flowing", "physical": "relaxed", "feeling_like": "laughing"}


def signals(features, baseline=None, seconds=6):
    return {**features, "speech_seconds": seconds, "baseline": baseline}


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def test_too_little_speech_is_ignored():
    assert voice.clean_voice_signals(signals(USUAL, seconds=0.5)) is None


@pytest.mark.parametrize("bad", [
    [1],
    {"speech_seconds": 3},
    signals({**USUAL, "pause_ratio": 2}),
    signals({**USUAL, "pitch_hz": "high"}),
    signals(USUAL, baseline={"pitch_hz": 100}),
])
def test_rejects_bad_signals(bad):
    with pytest.raises(voice.InvalidVoiceSignals):
        voice.clean_voice_signals(bad)


def test_baseline_changes_are_described():
    cleaned = voice.clean_voice_signals(signals(LOW_FLAT_SLOW, baseline=USUAL))
    reflection = voice.build_reflection(cleaned, "happy", "Happy/Energized")
    assert reflection["has_baseline"] is True
    assert "lower than usual" in reflection["summary"]
    assert "more quietly than usual" in " ".join(reflection["observations"])
    assert reflection["reflection_prompt"]


def test_same_as_usual_has_no_prompt():
    cleaned = voice.clean_voice_signals(signals(USUAL, baseline=USUAL))
    reflection = voice.build_reflection(cleaned, "calm", "Calm/Peaceful")
    assert reflection["observations"] == []
    assert reflection["reflection_prompt"] is None
    assert voice.to_voice_data(cleaned) is None


def test_without_baseline_uses_general_ranges():
    fast = {**USUAL, "syllable_rate": 6.5, "pitch_variability_st": 1.0}
    cleaned = voice.clean_voice_signals(signals(fast))
    reflection = voice.build_reflection(cleaned, "anxious", "Anxious/Worried")
    assert reflection["has_baseline"] is False
    assert "quite fast" in reflection["summary"]


def test_analyze_with_voice_signals(client):
    resp = client.post("/api/analyze", json={
        "initial_responses": HAPPY_INITIAL,
        "voice_signals": signals(LOW_FLAT_SLOW, baseline=USUAL),
    })
    assert resp.status_code == 200
    data = resp.get_json()
    assert data["analysis_details"]["voice_analyzed"] is True
    assert data["voice_reflection"]["summary"]


def test_analyze_rejects_bad_voice(client):
    resp = client.post("/api/analyze", json={"voice_signals": {"speech_seconds": "lots"}})
    assert resp.status_code == 400


def test_voice_script_is_served(client):
    resp = client.get("/static/js/voice-analyzer.js")
    assert resp.status_code == 200
    assert b"MoodLensVoice" in resp.data
