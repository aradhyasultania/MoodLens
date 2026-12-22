"""Tests for the emotional-intelligence layer: word ladder and self-awareness summary."""

import pytest

from moodlens_simplified import app
from src.core.emotion_words import EMOTION_WORDS
from src.core.word_library import mood_for_word
from src.core.pattern_tracker import PatternTracker

SAD_FACE = {"sad": 0.8, "neutral": 0.2}


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def record(day, detected, word=None, face=None, voice=None, feedback=None):
    return {
        "timestamp": f"2026-12-1{day}T10:00:00",
        "emotion": detected,
        "chosen_word": word,
        "face_mood": face,
        "voice_mood": voice,
        "actions_feedback": feedback or {},
    }


def test_every_word_belongs_to_one_mood():
    words = [item["word"] for items in EMOTION_WORDS.values() for item in items]
    assert len(words) == len(set(words))
    assert mood_for_word("lonely") == "sad"
    assert mood_for_word("made up") is None


def test_emotion_words_endpoint(client):
    moods = client.get("/api/emotion-words").get_json()["moods"]
    assert {m["mood"] for m in moods} == set(EMOTION_WORDS)
    assert all(m["words"] and m["label"] for m in moods)


def test_chosen_word_overrides_detected_mood():
    clean = PatternTracker.sanitize_check_in(record(1, "happy", word="lonely"))
    assert clean["emotion"] == "sad"
    assert clean["detected_emotion"] == "happy"


def test_unknown_word_and_bad_feedback_are_dropped():
    clean = PatternTracker.sanitize_check_in(
        record(1, "sad", word="<b>x</b>", face="weird", feedback={"Walk": 0.7, "Breathe": True, "Call": 1})
    )
    assert clean["chosen_word"] is None
    assert clean["emotion"] == "sad"
    assert clean["face_mood"] is None
    assert clean["actions_feedback"] == {"Call": 1.0}


def test_self_awareness_summary(client):
    check_ins = [
        record(1, "happy", word="lonely", face="sad", voice="happy", feedback={"3 Deep Breaths": 1}),
        record(2, "sad", word="lonely", face="sad", feedback={"3 Deep Breaths": 0.5, "Take a 10-minute walk": 0}),
        record(3, "tired", word="drained", face="happy"),
        record(4, "calm"),
    ]
    data = client.post("/api/patterns", json={
        "check_ins": check_ins, "days": 30, "client_time": "2026-12-15T12:00:00",
    }).get_json()
    sa = data["self_awareness"]
    assert sa["named_check_ins"] == 3
    assert sa["top_words"][0] == {"word": "lonely", "count": 2}
    assert sa["face_match"] == {"compared": 3, "matched": 2}
    assert sa["voice_match"] == {"compared": 1, "matched": 0}
    assert sa["helpful_actions"][0] == {"action": "3 Deep Breaths", "tried": 2, "helped": 0.75}
    # The student's own words drive the mood distribution.
    assert data["emotion_summary"]["sad"]["count"] == 2


def test_check_in_records_face_mood(client):
    data = client.post("/api/analyze", json={
        "initial_responses": {"feeling_like": "laughing"},
        "face_signals": SAD_FACE,
    }).get_json()
    assert data["check_in"]["face_mood"] == "sad"
    assert data["check_in"]["voice_mood"] is None


def test_every_recommended_action_has_a_guide():
    from src.core.emotion_detector import UnifiedEmotionDetector
    from src.core.recommendation_engine import RecommendationEngine

    detector, engine = UnifiedEmotionDetector(), RecommendationEngine()
    for emotion in detector.emotions:
        actions = detector.get_actions_for_emotion(emotion)
        for action in actions["immediate"] + actions["short_term"]:
            assert action["action"] in engine.action_implementations, action["action"]
