"""
Safety checks for MoodLens.

Looks for language in journaling text that suggests the person may be in
crisis, so the app can surface crisis resources right away. This is a simple
phrase match: it is meant to err on the side of showing help, not to diagnose.
"""

import re
from typing import Dict, Iterable, List

# Phrases are matched case-insensitively on word boundaries.
CRISIS_PHRASES: List[str] = [
    r"kill(ing)? myself",
    r"end(ing)? my life",
    r"take my (own )?life",
    r"want(ed)? to die",
    r"wish i (was|were) dead",
    r"better off dead",
    r"better off without me",
    r"suicid(e|al)",
    r"self[- ]?harm",
    r"hurt(ing)? myself",
    r"cut(ting)? myself",
    r"no reason to (live|go on)",
    r"don'?t want to (be here|live|exist) anymore",
    r"can'?t go on",
    r"end it all",
]

_CRISIS_RE = re.compile(r"\b(" + "|".join(CRISIS_PHRASES) + r")\b", re.IGNORECASE)

CRISIS_RESOURCES: List[Dict[str, str]] = [
    {
        "name": "988 Suicide & Crisis Lifeline",
        "contact": "Call or text 988 (US)",
        "url": "https://988lifeline.org",
    },
    {
        "name": "Crisis Text Line",
        "contact": "Text HOME to 741741 (US)",
        "url": "https://www.crisistextline.org",
    },
    {
        "name": "Outside the US",
        "contact": "Find a local helpline",
        "url": "https://findahelpline.com",
    },
    {
        "name": "Emergency services",
        "contact": "Call 911 or your local emergency number if you are in immediate danger",
        "url": "",
    },
]


def detect_crisis_language(texts: Iterable[str]) -> bool:
    """Return True if any text contains crisis language."""
    for text in texts:
        if isinstance(text, str) and _CRISIS_RE.search(text):
            return True
    return False
