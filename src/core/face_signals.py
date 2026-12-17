"""
Face signals for MoodLens.

The browser runs a facial-expression model on a few camera frames and sends
only the averaged expression scores (never the image). This module validates
those scores, maps them onto MoodLens's eight moods, and writes a short
reflection that treats the face as a clue rather than a verdict.
"""

from typing import Dict, Optional

# Labels produced by the browser model (FER-style, 7 expressions).
FACE_LABELS = ("angry", "disgust", "fear", "happy", "neutral", "sad", "surprise")

# How each expression contributes to the app's moods.
EXPRESSION_TO_MOOD: Dict[str, Dict[str, float]] = {
    "angry": {"frustrated": 1.0},
    "disgust": {"frustrated": 0.8, "overwhelmed": 0.2},
    "fear": {"anxious": 0.8, "overwhelmed": 0.2},
    "happy": {"happy": 1.0},
    "neutral": {"neutral": 0.6, "calm": 0.4},
    "sad": {"sad": 0.8, "tired": 0.2},
    "surprise": {"anxious": 0.5, "happy": 0.5},
}

# Plain words for each expression, used in the reflection text.
EXPRESSION_WORDS: Dict[str, str] = {
    "angry": "tense or angry",
    "disgust": "put off",
    "fear": "worried or tense",
    "happy": "happy",
    "neutral": "neutral",
    "sad": "sad",
    "surprise": "surprised",
}

MIN_SHARE = 0.15  # expressions below this share aren't mentioned


class InvalidFaceSignals(ValueError):
    pass


def clean_face_signals(raw) -> Optional[Dict[str, float]]:
    """Validate scores from the browser and normalize them to sum to 1."""
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise InvalidFaceSignals("face_signals must be an object")
    if len(raw) > 20:
        raise InvalidFaceSignals("Too many face expression scores")
    scores = {}
    for label, value in raw.items():
        if label not in FACE_LABELS:
            continue  # ignore labels we don't map, e.g. from a different model
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise InvalidFaceSignals("Face expression scores must be numbers")
        if not 0 <= value <= 1:
            raise InvalidFaceSignals("Face expression scores must be between 0 and 1")
        scores[label] = float(value)
    total = sum(scores.values())
    if total <= 0:
        return None
    return {label: score / total for label, score in scores.items()}


def face_to_mood_scores(signals: Dict[str, float]) -> Dict[str, float]:
    """Map expression shares onto mood scores (not normalized)."""
    moods: Dict[str, float] = {}
    for label, share in signals.items():
        for mood, weight in EXPRESSION_TO_MOOD[label].items():
            moods[mood] = moods.get(mood, 0.0) + share * weight
    return moods


def to_face_data(signals: Dict[str, float]) -> Dict:
    """Build the face_data dict the emotion detector reads."""
    moods = face_to_mood_scores(signals)
    top_mood = max(moods.items(), key=lambda item: item[1])[0]
    return {"cluster_scores": moods, "actionable_category": top_mood}


def build_reflection(signals: Dict[str, float], detected_emotion: str,
                     detected_name: str) -> Dict:
    """Describe what the face showed and, if it differs, invite reflection."""
    ranked = sorted(signals.items(), key=lambda item: item[1], reverse=True)
    shown = [(label, share) for label, share in ranked if share >= MIN_SHARE][:3]
    if not shown:
        shown = ranked[:1]

    top_label = shown[0][0]
    summary = f"Your face looked mostly {EXPRESSION_WORDS[top_label]}"
    if len(shown) > 1:
        others = " and ".join(EXPRESSION_WORDS[label] for label, _ in shown[1:])
        summary += f", with some signs of looking {others}"
    summary += "."

    face_moods = face_to_mood_scores(signals)
    face_top_mood = max(face_moods.items(), key=lambda item: item[1])[0]
    feeling = detected_name.split("/")[0].lower()

    prompt = None
    if top_label == "neutral" and detected_emotion not in ("neutral", "calm"):
        prompt = (
            f"You described feeling {feeling}, but your face stayed fairly neutral. "
            "Lots of people hold feelings in without noticing. "
            "Does it feel like you're keeping something in right now?"
        )
    elif face_top_mood != detected_emotion and face_moods.get(detected_emotion, 0) < 0.2:
        prompt = (
            f"You described feeling {feeling}, but your face looked more "
            f"{EXPRESSION_WORDS[top_label]}. Sometimes our faces show what we "
            "haven't put into words yet. Does any of that fit how you feel?"
        )

    return {
        "expressions": [
            {"label": label, "description": EXPRESSION_WORDS[label], "share": round(share, 3)}
            for label, share in shown
        ],
        "summary": summary,
        "reflection_prompt": prompt,
        "matches": prompt is None,
        "note": "Facial expressions are clues, not facts about how you feel. You know yourself best.",
    }

