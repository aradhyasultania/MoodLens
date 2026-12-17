"""
Voice signals for MoodLens.

The browser measures how the student spoke (pitch, pitch movement, loudness,
pace, pauses) and sends only those numbers, plus the student's own baseline
from earlier check-ins when there is one. Audio is never uploaded.

Voice is a weak signal on its own, so this module describes *changes*
("quieter and slower than usual") and asks the student whether they fit,
rather than declaring an emotion.
"""

from typing import Dict, List, Optional, Tuple

# Accepted ranges for each feature (anything outside is rejected).
FEATURE_RANGES: Dict[str, Tuple[float, float]] = {
    "pitch_hz": (0, 600),
    "pitch_variability_st": (0, 24),
    "loudness_db": (-120, 0),
    "pause_ratio": (0, 1),
    "syllable_rate": (0, 20),
}
MIN_SPEECH_SECONDS = 1.0

# General ranges used before a student has a baseline.
GENERAL = {
    "flat_variability_st": 1.5,
    "lively_variability_st": 4.0,
    "slow_rate": 3.0,
    "fast_rate": 5.5,
    "many_pauses": 0.45,
    "quiet_db": -38.0,
}


class InvalidVoiceSignals(ValueError):
    pass


def _clean_features(raw, name: str) -> Dict[str, float]:
    if not isinstance(raw, dict):
        raise InvalidVoiceSignals(f"{name} must be an object")
    cleaned = {}
    for key, (low, high) in FEATURE_RANGES.items():
        value = raw.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise InvalidVoiceSignals(f"{name}.{key} must be a number")
        if not low <= value <= high:
            raise InvalidVoiceSignals(f"{name}.{key} is out of range")
        cleaned[key] = float(value)
    return cleaned


def clean_voice_signals(raw) -> Optional[Dict]:
    """Validate voice features from the browser. Returns None if too little speech."""
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise InvalidVoiceSignals("voice_signals must be an object")
    speech = raw.get("speech_seconds")
    if isinstance(speech, bool) or not isinstance(speech, (int, float)) or not 0 <= speech <= 600:
        raise InvalidVoiceSignals("voice_signals.speech_seconds must be a number")
    if speech < MIN_SPEECH_SECONDS:
        return None
    features = _clean_features(raw, "voice_signals")
    baseline = raw.get("baseline")
    return {
        "features": features,
        "baseline": _clean_features(baseline, "baseline") if baseline is not None else None,
        "speech_seconds": float(speech),
    }


def _observations(signals: Dict) -> List[Dict]:
    """List notable traits, each with a key, plain description and mood hints."""
    f = signals["features"]
    b = signals["baseline"]
    obs = []

    def add(key, text, moods):
        obs.append({"key": key, "text": text, "moods": moods})

    if b:
        if b["pitch_hz"] and f["pitch_hz"]:
            change = (f["pitch_hz"] - b["pitch_hz"]) / b["pitch_hz"]
            if change > 0.08:
                add("higher_pitch", "your voice was higher than usual", {"anxious": 1.0, "happy": 0.4})
            elif change < -0.08:
                add("lower_pitch", "your voice was lower than usual", {"sad": 0.8, "tired": 0.8})
        if f["pitch_variability_st"] < b["pitch_variability_st"] * 0.7:
            add("flatter", "your tone was flatter than usual", {"sad": 0.8, "tired": 0.8, "neutral": 0.5})
        elif f["pitch_variability_st"] > b["pitch_variability_st"] * 1.4:
            add("livelier", "your tone moved around more than usual", {"happy": 0.8, "anxious": 0.5, "frustrated": 0.3})
        if f["loudness_db"] < b["loudness_db"] - 4:
            add("quieter", "you spoke more quietly than usual", {"sad": 0.8, "tired": 0.8})
        elif f["loudness_db"] > b["loudness_db"] + 4:
            add("louder", "you spoke louder than usual", {"frustrated": 0.8, "happy": 0.4})
        if f["syllable_rate"] > b["syllable_rate"] * 1.15:
            add("faster", "you spoke faster than usual", {"anxious": 0.9, "frustrated": 0.4, "happy": 0.3})
        elif f["syllable_rate"] < b["syllable_rate"] * 0.85:
            add("slower", "you spoke more slowly than usual", {"tired": 0.9, "sad": 0.6})
        if f["pause_ratio"] > b["pause_ratio"] + 0.1:
            add("more_pauses", "you paused more than usual", {"sad": 0.6, "tired": 0.6, "overwhelmed": 0.6})
    else:
        if f["pitch_variability_st"] < GENERAL["flat_variability_st"]:
            add("flat", "your tone was fairly flat", {"sad": 0.6, "tired": 0.6, "neutral": 0.5})
        elif f["pitch_variability_st"] > GENERAL["lively_variability_st"]:
            add("lively", "your tone was lively and expressive", {"happy": 0.7, "anxious": 0.4})
        if f["syllable_rate"] > GENERAL["fast_rate"]:
            add("fast", "you spoke quite fast", {"anxious": 0.8, "frustrated": 0.3})
        elif 0 < f["syllable_rate"] < GENERAL["slow_rate"]:
            add("slow", "you spoke quite slowly", {"tired": 0.8, "sad": 0.5})
        if f["pause_ratio"] > GENERAL["many_pauses"]:
            add("pauses", "you paused a lot", {"sad": 0.5, "tired": 0.5, "overwhelmed": 0.5})
        if f["loudness_db"] < GENERAL["quiet_db"]:
            add("quiet", "you spoke quietly", {"sad": 0.6, "tired": 0.6})
    return obs


def voice_to_mood_scores(signals: Dict) -> Dict[str, float]:
    moods: Dict[str, float] = {}
    for item in _observations(signals):
        for mood, weight in item["moods"].items():
            moods[mood] = moods.get(mood, 0.0) + weight
    return moods


def to_voice_data(signals: Dict) -> Optional[Dict]:
    """Build the voice_data dict the emotion detector reads, or None if nothing notable."""
    moods = voice_to_mood_scores(signals)
    if not moods:
        return None
    top = max(moods.items(), key=lambda item: item[1])[0]
    return {"cluster_scores": moods, "actionable_category": top}


def _join(parts: List[str]) -> str:
    if len(parts) == 1:
        return parts[0]
    return ", ".join(parts[:-1]) + " and " + parts[-1]


def build_reflection(signals: Dict, detected_emotion: str, detected_name: str) -> Dict:
    obs = _observations(signals)
    has_baseline = signals["baseline"] is not None
    feeling = detected_name.split("/")[0].lower()

    if obs:
        lead = "Today" if has_baseline else "In this recording,"
        summary = f"{lead} {_join([o['text'] for o in obs[:3]])}."
    else:
        summary = ("Your voice sounded about the same as usual."
                   if has_baseline else "Nothing stood out in how you spoke.")

    moods = voice_to_mood_scores(signals)
    prompt = None
    if moods:
        top = max(moods.items(), key=lambda item: item[1])[0]
        if top != detected_emotion and moods.get(detected_emotion, 0) < 0.5:
            prompt = (
                f"You described feeling {feeling}. The way you spoke might hint at something a bit "
                f"different, maybe feeling {top}. Does that ring true at all?"
            )

    note = ("Voice is compared with your own earlier check-ins on this device."
            if has_baseline else
            "After a few check-ins with voice, MoodLens compares you with your own usual voice instead of general averages.")
    return {
        "observations": [o["text"] for o in obs],
        "summary": summary,
        "reflection_prompt": prompt,
        "matches": prompt is None,
        "has_baseline": has_baseline,
        "note": note,
    }
