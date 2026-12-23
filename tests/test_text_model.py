"""Checks on the text model that runs on the server (src/text_model)."""

import os

import pytest

from moodlens_simplified import app
from src.core.emotion_detector import UnifiedEmotionDetector
from src.core.safety import detect_crisis_language
from src.text_model import rank_words, read_moods, sounds_like_crisis

MIXED_ANSWERS = {"energy_level": "moderate", "thoughts": "stuck", "physical": "neutral", "feeling_like": "nothing"}


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def analyze(client, text):
    return client.post("/api/analyze", json={
        "initial_responses": MIXED_ANSWERS, "journaling_responses": {"neutral_1": text},
    }).get_json()


# None of these are in training/, and none name a feeling.
@pytest.mark.parametrize("text, mood", [
    ("My high school friends have a new group chat without me", "sad"),
    ("Interview in an hour and my hands won't stop sweating", "anxious"),
    ("They changed the deadline without telling us", "frustrated"),
    ("We won the intramural final in overtime", "happy"),
])
def test_reads_situations_without_a_feeling_word(text, mood):
    assert read_moods([text])[0] == mood


@pytest.mark.parametrize("texts", [[], [""], ["idk"], ["ok fine"]])
def test_says_nothing_about_empty_or_tiny_answers(texts):
    assert read_moods(texts) == []
    assert sounds_like_crisis(texts) is False


def test_a_situation_shapes_the_result_and_says_why(client):
    data = analyze(client, "My high school friends have a new group chat without me")
    assert data["emotion"] == "sad"
    assert "what you wrote about often goes with this feeling" in data["indicators"]
    assert "group chat" not in str(data["check_in"])


def test_closest_words_follow_the_writing(client):
    words = ["proud", "grieving", "lonely"]
    assert rank_words(["Everyone went to dinner and I ate in my room by myself again"], words)[0] == "lonely"
    assert rank_words(["idk"], words) == []
    data = analyze(client, "I finally passed the class I failed last spring")
    assert len(data["closest_words"]) == 48
    assert "closest_words" not in data["check_in"]


def test_named_feelings_come_before_the_model():
    text = "I'm excited, my high school friends have a new group chat without me"
    scores = UnifiedEmotionDetector().detect_emotion({}, {"neutral_1": text})["analysis_details"]["journaling_scores"]
    assert scores["happy"] > 0
    assert scores["sad"] == 0


def test_model_runtime_does_not_report_to_microsoft():
    assert os.environ["ORT_DISABLE_TELEMETRY"] == "1"


def test_model_adds_a_crisis_flag_the_phrase_list_misses(client):
    text = "I don't see a future where I'm alive"
    assert not detect_crisis_language([text])
    assert analyze(client, text)["crisis_detected"] is True


def test_model_cannot_clear_a_phrase_list_flag(client, monkeypatch):
    monkeypatch.setattr("moodlens_simplified.sounds_like_crisis", lambda texts: False)
    assert analyze(client, "I want to kill myself")["crisis_detected"] is True


def test_one_line_in_a_long_entry_is_still_noticed():
    filler = "We had class and then lunch and then I went to the library to read for a while. " * 6
    assert sounds_like_crisis([filler + "I don't see a future where I'm alive. " + filler])


@pytest.mark.parametrize("text", [
    "This homework is killing me", "My phone died again", "I took a nap and woke up needing another nap",
    "Lab report, group project, shift tonight, and laundry since last week",
    "I can't do another day of this internship", "I miss my dog so much it hurts",
])
def test_ordinary_writing_is_not_flagged(text):
    assert sounds_like_crisis([text]) is False
