"""
The word library: every word MoodLens can suggest, with the mood it belongs
to, a short hint, an example and the shape it is drawn as.

It joins two sources. The word ladder (emotion_words.py) gives the 48 words a
check-in offers. content/emotions.json gives every word its card: a definition,
how close words differ, campus examples, a fact and actions with sources.
len(WORDS) is the number of words MoodLens has.
"""

import hashlib
import json
from pathlib import Path
from typing import Dict, Optional

from src.core.emotion_words import EMOTION_WORDS, MOOD_COLOUR, MOOD_LABELS
from src.core.safety import CRISIS_PHRASES, IMMINENT_CUES

LIBRARY = json.loads((Path(__file__).resolve().parents[2] / "content" / "emotions.json").read_text(encoding="utf-8"))

# A shape code is one letter per check-in question, in order: energy (high,
# moderate, low), thoughts (racing, flowing, stuck), body (tense, neutral,
# relaxed), and what you feel like doing (crying, screaming, laughing,
# nothing, or "-" for none).
MOOD_SHAPES = {
    "anxious": "hrt-", "sad": "lfnc", "frustrated": "msts", "overwhelmed": "hst-",
    "calm": "lfr-", "happy": "hfrl", "neutral": "msnn", "tired": "lsr-",
}
CARD_SHAPES = {
    "stressed": "hrt-", "anxious": "hrts", "overwhelmed": "hsts", "dread": "lst-", "pressured": "mst-",
    "on edge": "hrtn", "down": "lfnc", "sad": "mfrc", "lonely": "lfnn", "homesick": "mfnc",
    "drained": "lsr-", "discouraged": "lsnc", "hurt": "mrtc", "rejected": "mstc", "left out": "mfrn",
    "embarrassed": "hrnc", "ashamed": "lstc", "disappointed": "mrnc", "angry": "hfts", "frustrated": "msts",
    "irritated": "hft-", "resentful": "lsts", "jealous": "mrts", "betrayed": "hrtc", "good": "mfrl",
    "calm": "lfr-", "content": "mfr-", "proud": "hfrl", "grateful": "mfnl", "excited": "hrnl",
}

# Moods and hints for card words that aren't on the ladder.
_CARD_ONLY = {
    "stressed": ("overwhelmed", "the demands on you feel like too much"),
    "anxious": ("anxious", "worried about what might happen"),
    "overwhelmed": ("overwhelmed", "so much that you can't start"),
    "dread": ("anxious", "one specific bad thing is coming"),
    "down": ("sad", "a low mood without one clear cause"),
    "sad": ("sad", "something you cared about is gone or went wrong"),
    "rejected": ("sad", "someone said no, and it feels personal"),
    "left out": ("sad", "everyone else was asked"),
    "embarrassed": ("sad", "other people saw it happen"),
    "ashamed": ("sad", "feeling bad about who you are"),
    "frustrated": ("frustrated", "something keeps blocking you"),
    "betrayed": ("frustrated", "someone you trusted broke it"),
    "good": ("happy", "things are going fine, and you notice"),
    "calm": ("calm", "steady, with nothing pulling at you"),
    "happy": ("happy", "something good is lifting you"),
    "flat": ("neutral", "not much of anything right now"),
    "tired": ("tired", "low on energy"),
}


def _card(entry: Dict, names: Dict) -> Dict:
    return {
        "definition": entry["definition"],
        "near": [{"word": names[n["id"]], "difference": n["difference"]} for n in entry["neighbours"]],
        "body": entry["body"],
        "situations": [s["text"] for s in entry["situations"]],
        "fact": entry["funFact"],
        "factSource": entry.get("funFactSource"),
        "actions": entry["actions"],
    }


def _build_words() -> Dict[str, Dict]:
    words = {}
    for mood, items in EMOTION_WORDS.items():
        for i, item in enumerate(items):
            shape = MOOD_SHAPES[mood]
            # Vary energy and thoughts so words in one mood don't all look the same.
            words[item["word"]] = {
                "mood": mood, "hint": item["hint"], "example": item["example"], "broad": False,
                "shape": "hml"[(i + 1) % 3] + "frs"[i % 3] + shape[2:],
            }
    names = {e["id"]: e["name"].lower() for e in LIBRARY["emotions"]}
    for entry in LIBRARY["emotions"]:
        name = names[entry["id"]]
        if name in _CARD_ONLY:
            mood, hint = _CARD_ONLY[name]
            words[name] = {"mood": mood, "hint": hint, "example": entry["situations"][0]["text"], "shape": MOOD_SHAPES[mood]}
        words[name].update(
            shape=CARD_SHAPES.get(name, words[name]["shape"]),
            # The mood names are broad too, so the page offers closer words.
            broad=entry["level"] == "broad" or name in EMOTION_WORDS,
            card=_card(entry, names),
        )
    return words


WORDS = _build_words()

# What the pages need, sent once as a script the browser can keep (see /word-library.js).
WORD_DATA = {
    "words": WORDS,
    "moods": [
        {"mood": m, "label": MOOD_LABELS[m], "colour": MOOD_COLOUR[m], "shape": MOOD_SHAPES[m]}
        for m in EMOTION_WORDS
    ],
    "fallbackAction": LIBRARY["fallbackAction"],
}
WORD_SCRIPT = "".join(
    f"window.{name} = {json.dumps(value, separators=(',', ':'))};"
    for name, value in (
        ("MOODLENS_WORDS", WORD_DATA),
        ("MOODLENS_CRISIS", {"phrases": CRISIS_PHRASES, "cues": IMMINENT_CUES}),
    )
)
WORD_SCRIPT_VERSION = hashlib.sha256(WORD_SCRIPT.encode()).hexdigest()[:12]


def mood_for_word(word: str) -> Optional[str]:
    """The broad mood a word belongs to, or None if MoodLens doesn't know it."""
    entry = WORDS.get(word)
    return entry["mood"] if entry else None
