"""
Emotion-word ladder for MoodLens.

Each broad mood has more precise words with a one-line hint, so a student can
move from "sad" to the word that actually fits ("lonely", "discouraged"...).
Naming a feeling precisely is the core emotional-intelligence skill MoodLens
practices.
"""

from typing import Dict, List, Optional

EMOTION_WORDS: Dict[str, List[Dict[str, str]]] = {
    "anxious": [
        {"word": "nervous", "hint": "uneasy about something coming up"},
        {"word": "worried", "hint": "your mind keeps returning to what could go wrong"},
        {"word": "insecure", "hint": "doubting yourself or your place"},
        {"word": "restless", "hint": "can't settle or sit still"},
        {"word": "scared", "hint": "feeling unsafe or under threat"},
        {"word": "on edge", "hint": "tense and easily startled"},
    ],
    "sad": [
        {"word": "lonely", "hint": "wanting connection you don't have right now"},
        {"word": "disappointed", "hint": "something didn't go the way you hoped"},
        {"word": "hurt", "hint": "someone's words or actions stung"},
        {"word": "discouraged", "hint": "losing hope that effort will pay off"},
        {"word": "homesick", "hint": "missing people or places you love"},
        {"word": "grieving", "hint": "mourning a loss"},
    ],
    "frustrated": [
        {"word": "irritated", "hint": "small things are getting to you"},
        {"word": "resentful", "hint": "feeling treated unfairly"},
        {"word": "impatient", "hint": "things are moving too slowly"},
        {"word": "angry", "hint": "a strong sense that something is wrong"},
        {"word": "jealous", "hint": "wanting what someone else has"},
        {"word": "powerless", "hint": "stuck in something you can't change"},
    ],
    "overwhelmed": [
        {"word": "swamped", "hint": "too many tasks, not enough time"},
        {"word": "scattered", "hint": "attention pulled in every direction"},
        {"word": "pressured", "hint": "feeling others' expectations weighing on you"},
        {"word": "stuck", "hint": "don't know where to start"},
        {"word": "behind", "hint": "feeling like you can't catch up"},
        {"word": "paralyzed", "hint": "so much that you freeze"},
    ],
    "calm": [
        {"word": "relaxed", "hint": "body and mind at ease"},
        {"word": "content", "hint": "satisfied with how things are"},
        {"word": "settled", "hint": "things feel in place"},
        {"word": "grounded", "hint": "steady and present"},
        {"word": "relieved", "hint": "a weight has lifted"},
        {"word": "peaceful", "hint": "quiet inside"},
    ],
    "happy": [
        {"word": "excited", "hint": "looking forward to something"},
        {"word": "grateful", "hint": "thankful for something or someone"},
        {"word": "proud", "hint": "you did something that matters to you"},
        {"word": "hopeful", "hint": "expecting things to get better"},
        {"word": "connected", "hint": "close to the people around you"},
        {"word": "playful", "hint": "light and up for fun"},
    ],
    "neutral": [
        {"word": "numb", "hint": "feelings seem switched off"},
        {"word": "bored", "hint": "nothing is holding your interest"},
        {"word": "indifferent", "hint": "you don't much care either way"},
        {"word": "disconnected", "hint": "distant from yourself or others"},
        {"word": "unsure", "hint": "can't tell what you feel yet"},
        {"word": "okay", "hint": "genuinely fine, nothing big going on"},
    ],
    "tired": [
        {"word": "drained", "hint": "emotionally used up"},
        {"word": "sleepy", "hint": "your body needs sleep"},
        {"word": "burnt out", "hint": "worn down by too much for too long"},
        {"word": "unmotivated", "hint": "hard to care about starting"},
        {"word": "sluggish", "hint": "slow and heavy"},
        {"word": "worn out", "hint": "tired from a long stretch of effort"},
    ],
}

MOOD_LABELS = {
    "anxious": "Anxious", "sad": "Sad", "frustrated": "Frustrated", "overwhelmed": "Overwhelmed",
    "calm": "Calm", "happy": "Happy", "neutral": "Flat", "tired": "Tired",
}

# Mood Meter family (energy x pleasantness), used for colour.
MOOD_FAMILY = {
    "anxious": "red", "frustrated": "red", "overwhelmed": "red", "happy": "yellow",
    "sad": "blue", "tired": "blue", "calm": "green", "neutral": "grey",
}

_WORD_TO_MOOD = {item["word"]: mood for mood, items in EMOTION_WORDS.items() for item in items}


def mood_for_word(word: str) -> Optional[str]:
    """Return the broad mood a ladder word belongs to, or None if it isn't one."""
    return _WORD_TO_MOOD.get(word)
