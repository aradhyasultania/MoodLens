"""
Mood scoring for MoodLens.

Turns the four quick answers and the student's own writing into points for
each of the eight moods.

Named feelings are found with word lists: they recognize feelings
the student says they have now, and skips feelings that are negated ("not
worried"), wished for ("I want to feel calm"), past ("I was anxious last
week") or someone else's. Writing that names no feeling goes to src/text_model.
"""

import re
from typing import Dict, List

MOODS = ("anxious", "sad", "frustrated", "overwhelmed", "calm", "happy", "neutral", "tired")

# The line the student recognizes themselves in (question 4) decides. The other
# answers only settle what that leaves open. "Not sure" gives no points.
ANSWER_POINTS: Dict[str, Dict[str, Dict[str, int]]] = {
    "overall": {
        "good": {"happy": 1, "calm": 1},
        "okay": {"calm": 1, "neutral": 1},
        "bad": {"anxious": 1, "sad": 1, "frustrated": 1, "overwhelmed": 1},
    },
    "energy_level": {
        "high": {"happy": 1, "anxious": 1, "frustrated": 1},
        "low": {"tired": 1, "sad": 1},
    },
    "good_thought": {
        "looking_forward": {"happy": 5},
        "proud": {"happy": 5},
        "made_my_day": {"happy": 5},
        "fun": {"happy": 5},
        "relaxed": {"calm": 5},
    },
    "okay_thought": {
        "nothing_wrong": {"calm": 5},
        "normal_day": {"neutral": 5},
        "need_rest": {"tired": 5},
        "bugging": {"frustrated": 1},
        "going_well": {"happy": 1},
    },
    "bad_thought": {
        "go_wrong": {"anxious": 5},
        "too_much": {"overwhelmed": 5},
        "unfair": {"frustrated": 5},
        "loss": {"sad": 5},
        "exhausted": {"tired": 5},
        "flat": {"neutral": 5},
    },
}

# Ladder words that often go with a line, and with what it's about when that
# changes them. Closest first. Claude's judgment, not measured on students.
ANSWER_WORDS: Dict[str, Dict[str, List[str]]] = {
    "looking_forward": {"": ["excited", "hopeful"], "career": ["hopeful", "excited"],
                        "future": ["hopeful", "excited"], "health": ["hopeful", "excited"]},
    "proud": {"": ["proud"]},
    "made_my_day": {"": ["grateful", "connected"], "people": ["connected", "grateful"]},
    "fun": {"": ["playful"], "people": ["playful", "connected"]},
    "relaxed": {"": ["relaxed", "peaceful"]},
    "nothing_wrong": {"": ["content", "relaxed"]},
    "normal_day": {"": ["okay"]},
    "need_rest": {"": ["sleepy", "sluggish"]},
    "bugging": {"": ["irritated"]},
    "go_wrong": {"": ["worried", "nervous"], "classes": ["nervous", "worried"], "career": ["nervous", "insecure"],
                 "people": ["insecure", "worried"], "health": ["worried", "scared"]},
    "too_much": {"": ["swamped", "scattered"], "classes": ["swamped", "behind"], "career": ["pressured", "behind"],
                 "people": ["pressured", "scattered"], "family": ["pressured", "swamped"], "money": ["pressured", "stuck"],
                 "future": ["pressured", "stuck"]},
    "unfair": {"": ["resentful", "angry"], "classes": ["angry", "powerless"], "career": ["powerless", "resentful"],
               "family": ["powerless", "resentful"], "money": ["powerless", "resentful"],
               "health": ["powerless", "angry"], "future": ["powerless", "impatient"]},
    "loss": {"": ["homesick", "grieving"], "classes": ["disappointed", "discouraged"], "career": ["discouraged", "disappointed"],
             "people": ["lonely", "hurt"], "money": ["disappointed", "discouraged"], "health": ["discouraged", "grieving"],
             "future": ["discouraged", "disappointed"]},
    "exhausted": {"": ["drained", "worn out"], "classes": ["burnt out", "worn out"], "career": ["burnt out", "worn out"],
                  "health": ["worn out", "sluggish"]},
    "flat": {"": ["numb", "disconnected"], "people": ["disconnected", "numb"]},
}

POINTS_PER_PHRASE = 3
MAX_TEXT_POINTS = 9

# Regular expressions, matched on whole words. Keep entries specific: a word
# with an everyday second meaning ("down", "mad", "fine") needs its context.
MOOD_PHRASES: Dict[str, List[str]] = {
    "anxious": [
        r"worr(?:y|ied|ying|ies)", r"anxious", r"anxiety", r"nervous", r"stress(?:ed|ing|ful)?",
        r"panic(?:k?ing|ked|ky)?", r"scared", r"afraid", r"terrified", r"dread(?:ing)?", r"on edge",
        r"restless", r"tense", r"racing thoughts", r"can't stop thinking", r"overthinking",
        r"heart(?: is|'s)? (?:racing|pounding)", r"chest (?:is|feels) tight", r"shaking", r"freaking out",
    ],
    "sad": [
        r"sad(?:ness)?", r"depressed", r"(?:feel|feeling|felt|am|i'm|so|really) down", r"hopeless",
        r"empty", r"lonely", r"alone", r"by myself", r"left out", r"cry(?:ing)?", r"cried", r"tears",
        r"grie(?:f|ving)", r"heartbroken", r"broke up", r"break ?up", r"dumped me", r"passed away",
        r"died", r"disappointed", r"discouraged", r"hurts?", r"worthless", r"homesick",
        r"miss (?:my|him|her|them|you|home|being)", r"nothing matters", r"can't get out of bed",
    ],
    "frustrated": [
        r"frustrat(?:ed|ing|ion)", r"angry", r"anger", r"mad (?:at|about|that)", r"(?:so|really) mad",
        r"pissed(?: off)?", r"irritat(?:ed|ing)", r"annoy(?:ed|ing)", r"furious", r"rage", r"fed up",
        r"sick of", r"unfair", r"not fair", r"resent(?:ful)?", r"want to scream", r"(?:group|partner|teammates?|they|he|she) did nothing",
        r"drives? me crazy",
    ],
    "overwhelmed": [
        r"overwhelm(?:ed|ing)", r"too much", r"too many", r"can't cope", r"can't handle",
        r"can't keep up", r"drowning", r"swamped", r"paraly[sz]ed", r"stuck", r"racing thoughts",
        r"don't(?: even)? know where to start", r"everything at once", r"falling behind", r"so behind",
        r"haven't(?: even)? started", r"breaking down", r"pil(?:ing|ed) up",
    ],
    "calm": [
        r"calm", r"peaceful", r"relaxed", r"centered", r"balanced", r"(?:am|i'm|feel|feeling|so|pretty|quite) content", r"at ease",
        r"at peace", r"comfortable", r"grounded", r"settled", r"relieved",
    ],
    "happy": [
        r"happy", r"joy(?:ful)?", r"excited", r"energi[sz]ed", r"optimistic", r"hopeful", r"grateful",
        r"thankful", r"proud", r"amazing", r"wonderful", r"fantastic", r"smiling", r"laughing",
        r"celebrat(?:e|ing)", r"can't wait", r"got the (?:job|internship|offer|part|role)", r"got (?:in|into|accepted)", r"made the team",
    ],
    "neutral": [
        r"numb", r"meh", r"indifferent", r"bored", r"don't feel anything", r"feel nothing",
        r"feel(?:ing)? flat", r"feel(?:ing)? (?:okay|ok|fine)", r"nothing special", r"normal day",
        r"disconnected", r"don't care",
    ],
    "tired": [
        r"tired", r"exhaust(?:ed|ing|ion)", r"drained", r"fatigued?", r"worn out", r"burn(?:ed|t) out",
        r"burnout", r"no energy", r"sleepy", r"running on empty", r"unmotivated",
        r"(?:didn't|haven't|barely|can't) (?:sleep|slept)", r"no sleep", r"need(?: some)? (?:rest|sleep)",
        r"only slept", r"slept (?:[1-4]|one|two|three|four) hours", r"all[- ]nighter",
    ],
}

_PHRASE_RES = {
    mood: re.compile(r"\b(?:" + "|".join(phrases) + r")\b")
    for mood, phrases in MOOD_PHRASES.items()
}

_CLAUSE_SPLIT = re.compile(r"[.!?;\n]+|,|\b(?:but|though|although|however|because)\b")
# A negation reaches a few words forward: "not at all worried", "never really sad".
_NEGATED = re.compile(r"(?:\b(?:not|no|never|without|hardly|isn't|wasn't|aren't|don't|didn't|doesn't|won't|"
                      r"can't|cannot|couldn't|nothing to be|stopped|no longer)\b)(?: [\w']+){0,3} ?$")
# "not just tired", "can't stop crying" and "not only sad" still mean the feeling is there.
_NOT_REALLY_NEGATED = re.compile(r"\b(?:not (?:just|only)|(?:can't|couldn't|don't) (?:stop|help))\b[^.]*$")
_WISHED = re.compile(r"\b(?:want|wish|hope|hoping|like|love|need|trying|try|help(?:s|ed)? me|supposed)"
                     r"(?: [\w']+){0,3} (?:to )?(?:feel|be|become|get|stay|calm|relax)\b|"
                     r"\b(?:want|wish|need|would like|trying) to\b|\bif i (?:was|were|felt)\b|\bfeel (?:more|less)\b")
# "I want to cry" and "I need sleep" are feelings, not wishes to feel something else.
_URGES = re.compile(r"^cry|scream|^need")
_PAST = re.compile(r"\b(?:used to|last (?:week|month|year|semester|term|night)|yesterday|(?:days?|weeks?|months?|years?) ago|"
                   r"back then|earlier this)\b")
# Losses stay true after the day they happened.
_LASTING = re.compile(r"died|passed away|broke up|break ?up|dumped me|slept|nighter|grie|miss ")
_SOMEONE_ELSE = re.compile(r"\b(?:he|she|they|(?:my|our|the) (?:\w+ )?(?:friend|roommate|mom|mum|dad|sister|brother|"
                           r"partner|boyfriend|girlfriend|professor|parents?|friends)) "
                           r"(?:is|was|are|were|feels?|seems?|gets?|got|looks?)(?: [\w']+){0,2} ?$")
# "My phone died" isn't a loss.
_GADGET = re.compile(r"\b(?:phone|laptop|computer|battery|car|wifi)(?: (?:just|also))? ?$")


def normalize(text: str) -> str:
    """Lowercase and straighten the curly apostrophes phones type."""
    return re.sub(r"\s+", " ", text.lower().replace("’", "'").replace("‘", "'")
                  .replace("cannot", "can't").replace("can not", "can't"))


def score_answers(responses: Dict[str, str]) -> Dict[str, float]:
    scores = {mood: 0.0 for mood in MOODS}
    for question, answer in responses.items():
        for mood, points in ANSWER_POINTS.get(question, {}).get(answer, {}).items():
            scores[mood] += points
    return scores


def words_from_answers(responses: Dict[str, str]) -> List[str]:
    """Ladder words that often go with these answers, closest first."""
    words: List[str] = []
    for question in ("bad_thought", "good_thought", "okay_thought"):
        by_topic = ANSWER_WORDS.get(responses.get(question), {"": []})
        words += by_topic.get(responses.get("topic"), by_topic[""])
    return words


def find_feelings(text: str) -> Dict[str, List[str]]:
    """Phrases in the text that say how the student feels now, by mood."""
    found: Dict[str, List[str]] = {}
    for clause in _CLAUSE_SPLIT.split(normalize(re.sub(r"([.!?;\n])", r"\1 ", text))):
        past = _PAST.search(clause)
        for mood, regex in _PHRASE_RES.items():
            for match in regex.finditer(clause):
                phrase, before = match.group(0), clause[:match.start()]
                if past and not _LASTING.search(phrase):
                    continue
                if _NEGATED.search(before) and not _NOT_REALLY_NEGATED.search(before):
                    continue
                if _WISHED.search(clause[:match.end()]) and not _URGES.search(phrase):
                    continue
                if _SOMEONE_ELSE.search(before) or _GADGET.search(before):
                    continue
                if phrase not in found.setdefault(mood, []):
                    found[mood].append(phrase)
    return {mood: phrases for mood, phrases in found.items() if phrases}


def score_feelings(feelings: Dict[str, List[str]]) -> Dict[str, float]:
    scores = {mood: 0.0 for mood in MOODS}
    for mood, phrases in feelings.items():
        scores[mood] = min(len(phrases) * POINTS_PER_PHRASE, MAX_TEXT_POINTS)
    return scores
