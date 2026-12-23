"""
Face signals for MoodLens.

The browser measures a few visible things on some camera frames (a smile,
raised or lowered eyebrows) and sends only those numbers, never the image. This
module validates them, turns them into a small hint for the eight moods, and
writes a short reflection. It describes what the face did, not what it means.
"""

from typing import Dict, List, Optional

# How strong each cue must be to count as visible. Set on photos of 19 people
# posing eight expressions; see training/README.md.
VISIBLE_AT = {"smile": 0.35, "brows_raised": 0.4, "brows_lowered": 0.15}

CUE_WORDS = {
    "smile": "a smile",
    "brows_raised": "raised eyebrows",
    "brows_lowered": "lowered eyebrows",
}

# Raised eyebrows go with worry as often as with excitement.
CUE_TO_MOOD: Dict[str, Dict[str, float]] = {
    "smile": {"happy": 1.0},
    "brows_raised": {"anxious": 0.5, "happy": 0.5},
    "brows_lowered": {"frustrated": 0.6, "anxious": 0.4},
}
STILL_FACE = {"neutral": 0.6, "calm": 0.4}

PLEASANT = ("happy", "calm")


class InvalidFaceSignals(ValueError):
    pass


def clean_face_signals(raw) -> Optional[Dict[str, float]]:
    """Validate the cue strengths (0 to 1) the browser measured."""
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise InvalidFaceSignals("face_signals must be an object")
    if len(raw) > 20:
        raise InvalidFaceSignals("Too many face cues")
    cues = {}
    for cue, value in raw.items():
        if cue not in VISIBLE_AT:
            continue
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise InvalidFaceSignals("Face cues must be numbers")
        if not 0 <= value <= 1:
            raise InvalidFaceSignals("Face cues must be between 0 and 1")
        cues[cue] = float(value)
    return cues or None


def visible_cues(cues: Dict[str, float]) -> List[str]:
    return [cue for cue, threshold in VISIBLE_AT.items() if cues.get(cue, 0) >= threshold]


def to_face_data(cues: Dict[str, float]) -> Dict:
    """Build the face_data dict the emotion detector reads."""
    moods: Dict[str, float] = {}
    for cue in visible_cues(cues):
        for mood, weight in CUE_TO_MOOD[cue].items():
            moods[mood] = moods.get(mood, 0.0) + weight
    ranked = sorted(moods.values(), reverse=True) + [0, 0]
    return {
        "cluster_scores": moods or STILL_FACE,
        # Patterns compares this with the student's word, so it stays empty for
        # a still face or raised eyebrows, which don't point to one mood.
        "actionable_category": max(moods, key=moods.get) if ranked[0] > ranked[1] else None,
    }


def build_reflection(cues: Dict[str, float], detected_emotion: str, detected_name: str) -> Dict:
    """Describe what the face did and, if it differs, invite reflection."""
    shown = visible_cues(cues)
    feeling = detected_name.split("/")[0].lower()
    if shown:
        summary = f"The camera picked up {' and '.join(CUE_WORDS[cue] for cue in shown)}."
    else:
        summary = "Your face stayed fairly still."

    prompt = None
    if not shown and detected_emotion not in ("neutral", "calm", "tired"):
        prompt = (
            f"You described feeling {feeling}, but your face stayed fairly still. "
            "Lots of people hold feelings in without noticing. "
            "Does it feel like you're keeping something in right now?"
        )
    elif "smile" in shown and detected_emotion not in PLEASANT:
        prompt = (
            f"You described feeling {feeling}, and you were smiling. "
            "People often smile through hard moments, or just at a camera. "
            "Is either of those true right now?"
        )
    elif "brows_lowered" in shown and "smile" not in shown and detected_emotion in PLEASANT:
        prompt = (
            f"You described feeling {feeling}, and your eyebrows were pulled down. "
            "That can be tension, concentration or just bright light. "
            "Is anything bothering you a little?"
        )

    return {
        "cues": shown,
        "summary": summary,
        "reflection_prompt": prompt,
        "matches": prompt is None,
        "note": "Faces are clues, not facts about how you feel. You know yourself best.",
    }
