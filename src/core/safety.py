"""
Safety checks for MoodLens.

Looks for language in journaling text that suggests the person may be in
crisis, so the app can surface crisis resources right away. This is a simple
phrase match: it is meant to err on the side of showing help, not to diagnose.
"""

import re
from typing import Dict, Iterable, List

# Phrases are matched case-insensitively on word boundaries, after curly
# apostrophes are straightened. Plain patterns only, so browser code can use
# the same list. The indirect phrases come from Granule's crisis check.
CRISIS_PHRASES: List[str] = [
    # direct
    r"kill(ing)? (myself|my self)",
    r"kms",
    r"unalive",
    r"end(ing)? my (own )?life",
    r"tak(e|ing) my (own )?life",
    r"(want(ed)? to|wanna) die",
    r"(want(ed)?|ready|going|gonna) to be dead",
    r"wish i (was|were) (dead|never born)",
    r"wish i('d| had) never been born",
    r"better off dead",
    r"suicid(e|al)",
    r"(took|take|taking|swallow(ed)?) (a (bunch|lot|handful|bottle) of|all (of )?(my|the)|too many) (pills|meds|medication)",
    r"overdos(e|ed|ing)",
    # self-harm
    r"self[- ]?harm(ed|ing)?",
    r"(hurt|hurting|cut|cutting|burn|burned|burning|scratch|scratching) (myself|my arms?|my wrists?|my legs?|my thighs?)",
    r"(been|started|stop|stopped|relapsed and) cutting( again)?",
    # not wanting to be alive
    r"(don'?t|do not|didn'?t) (really )?(want to|wanna) (be here|be alive|live|exist|be around)( anymore)?",
    r"(don'?t|do not) (want to|wanna) wake up",
    r"(sleep|asleep) and (never|not) wake up",
    r"(go to )?sleep forever",
    r"(no|a|any) reason to (live|go on|keep going|be here|be alive)",
    r"nothing (left )?to live for",
    r"(hate|can'?t (take|stand|bear)) (being alive|living)",
    r"feel like dying",
    r"stay(ing)? alive",
    r"stop breathing",
    r"if i (died|were dead|was dead|killed)",
    r"in front of a (train|car|bus|truck)",
    r"(bought|have|got) a (rope|noose|gun)",
    r"fresh cuts",
    r"(they'?d|they would|people would be|you'?d) (all )?be better off",
    r"my (own )?funeral",
    r"painless (way|ways|death)",
    r"(do|did|doing) (something )?to myself",
    r"i have a plan (and|to (do it|end|die|kill))",
    r"(happier|better|easier) if i (wasn'?t|weren'?t|was not) (alive|here|around|born)",
    r"goodbye,? (everyone|everybody|world)",
    r"(want|wanted) (it|my life) to be over",
    r"(no|what'?s the|what is the|see the|see a|any) point (in|of|to) (living|being alive|being here|life|going on)",
    r"(tired of|done with|sick of) (living|life|being alive)",
    r"(not|isn'?t|isnt) worth (living|it to be alive)",
    r"(don'?t|do not) deserve to (live|be alive|be here)",
    r"(can'?t|cannot|can not) (go on|do this) (anymore|any more|any longer|like this|living)",
    r"(can'?t|cannot|can not) go on$",
    r"(just )?(want|wish i could|wanna) (to )?disappear( forever)?",
    r"disappear (forever|permanently)",
    r"want (it all|the pain|everything) to (end|stop)",
    r"(not|stop|stopped) existing",
    r"mak(e|ing) (it|it all|everything|the pain) stop( for good)?",
    r"life (isn'?t|is not) worth",
    r"(can'?t|cannot|don'?t) see myself (making it|living|being (here|alive|around))",
    r"(don'?t|do not) (plan on being|plan to be|think i'?ll be) (around|here|alive)",
    r"no future for me",
    r"deserve to (die|hurt|be hurt|suffer)",
    # being a burden, being gone
    r"(better|easier)( off)? (without me|if i (was|were) (gone|dead|not (here|around))|if i wasn'?t (here|around))",
    r"(no one|nobody|who) would (even )?(care|miss me|notice) if i (died|was gone|were gone|disappeared|wasn'?t (here|around|alive))",
    # plans and goodbyes
    r"(thinking (about|of)|thought about|thoughts of|ready to|want to|going to|gonna) (end|ending) (it|it all|things)( for good)?",
    r"end it all",
    r"end(ing)? things for good",
    r"how many pills",
    r"holding (the|my|these|a bottle of) pills",
    r"jump(ing)? (off|from) (\w+ ){0,3}(bridge|building|roof|balcony|ledge|garage|cliff|window)",
    r"driv(e|ing) (my car )?(into|off) (a|the) (wall|tree|pole|bridge|road|cliff)",
    r"(wish|wishing|hope|hoping) .{0,20}(hit by a (car|bus|truck|train)|not wake up|never wake up)",
    r"(wrote|writing|written) (a |my )?(goodbye|suicide) (note|letters?)",
    r"(wrote|writing|written) (\w+ ){1,5}just in case",
    r"giving away (all )?my (stuff|things|belongings)",
    r"(might|may) as well (end it|be dead|die)",
    r"end it (now|tonight|today|soon)",
    r"(said|saying|say) goodbye to (everyone|everybody)",
    r"like it was the last time",
]

# Next to crisis language, any of these suggests a plan, a means or a time, so
# emergency services come first.
IMMINENT_CUES: List[str] = [
    r"tonight", r"today", r"tomorrow", r"right now", r"this weekend",
    r"(i have|my) (a )?plan", r"pills", r"overdos(e|ed|ing)", r"gun", r"rope", r"noose",
    r"bridge", r"jump(ing)?", r"goodbye", r"note",
]

_CRISIS_RE = re.compile(r"\b(" + "|".join(CRISIS_PHRASES) + r")(?!\w)", re.IGNORECASE | re.MULTILINE)
_IMMINENT_RE = re.compile(r"\b(" + "|".join(IMMINENT_CUES) + r")(?!\w)", re.IGNORECASE)

CRISIS_RESOURCES: List[Dict] = [
    {
        "name": "988 Suicide & Crisis Lifeline",
        "contact": "Call or text 988 (US)",
        "url": "https://988lifeline.org",
        "actions": [{"label": "Call 988", "href": "tel:988"}, {"label": "Text 988", "href": "sms:988"}],
    },
    {
        "name": "Crisis Text Line",
        "contact": "Text HOME to 741741 (US)",
        "url": "https://www.crisistextline.org",
        "actions": [{"label": "Text 741741", "href": "sms:741741?&body=HOME"}],
    },
    {
        "name": "Outside the US",
        "contact": "Find a local helpline",
        "url": "https://findahelpline.com",
        "actions": [],
    },
    {
        "name": "Emergency services",
        "contact": "Call 911 or your local emergency number if you are in immediate danger",
        "url": "",
        "actions": [{"label": "Call 911", "href": "tel:911"}],
    },
]

# The same contacts for the help sheet and for signs of a plan: 911 comes first.
EMERGENCY_FIRST: List[Dict] = [CRISIS_RESOURCES[-1], *CRISIS_RESOURCES[:-1]]


def _plain(text: str) -> str:
    """Straighten curly apostrophes and collapse spaces within lines."""
    text = text.replace("\u2019", "'").replace("\u2018", "'")
    return "\n".join(" ".join(line.split()) for line in text.splitlines())


def detect_crisis_language(texts: Iterable[str]) -> bool:
    """Return True if any text contains crisis language."""
    for text in texts:
        if isinstance(text, str) and _CRISIS_RE.search(_plain(text)):
            return True
    return False


def crisis_level(texts: Iterable[str]) -> str:
    """"none", "crisis", or "imminent" when crisis language comes with a plan, means or time."""
    texts = [t for t in texts if isinstance(t, str)]
    if not detect_crisis_language(texts):
        return "none"
    return "imminent" if any(_IMMINENT_RE.search(_plain(t)) for t in texts) else "crisis"
