"""
Reads what the student wrote with a small language model on our own server.

The word lists in mood_scoring only know feelings the student names. This
reads situations too ("my high school friends have a new group chat without
me"). Nothing is sent to an outside service and nothing is stored.

bge-small-en-v1.5 (BAAI, MIT license) turns text into 384 numbers, and
heads.json holds the small classifiers trained on top by training/train.py.
"""

import json
import os
import re
from functools import lru_cache
from pathlib import Path
from typing import Iterable, List

import numpy as np

# onnxruntime reports usage to Microsoft unless this is set before it loads.
os.environ["ORT_DISABLE_TELEMETRY"] = "1"
import onnxruntime
from tokenizers import Tokenizer

FOLDER = Path(__file__).parent

# The two likeliest moods must reach this together, or the model says nothing.
MIN_MOOD_PROBABILITY = 0.5
# The second mood is offered too when it is at least this share of the first.
SECOND_MOOD_RATIO = 0.5
# A missed crisis is worse than an extra help panel; see training/README.md.
CRISIS_PROBABILITY = 0.5

# How much closer a word counts when the student's answers point to it too.
PICKED_HEAD_START = 0.03

MIN_WORDS = 3
WINDOW_WORDS = 12


@lru_cache(maxsize=1)
def _load():
    tokenizer = Tokenizer.from_file(str(FOLDER / "tokenizer.json"))
    tokenizer.enable_truncation(256)
    tokenizer.enable_padding()
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 1
    session = onnxruntime.InferenceSession(
        str(FOLDER / "bge-small-en-v1.5-q8.onnx"), options, providers=["CPUExecutionProvider"]
    )
    return tokenizer, session


@lru_cache(maxsize=1)
def _heads():
    return json.loads((FOLDER / "heads.json").read_text())


def embed(texts: List[str]) -> np.ndarray:
    tokenizer, session = _load()
    rows = []
    for start in range(0, len(texts), 32):
        encoded = tokenizer.encode_batch(texts[start:start + 32])
        ids = np.array([e.ids for e in encoded], dtype=np.int64)
        mask = np.array([e.attention_mask for e in encoded], dtype=np.int64)
        output = session.run(None, {
            "input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids),
        })[0][:, 0]
        rows.append(output / np.linalg.norm(output, axis=1, keepdims=True))
    return np.vstack(rows)


def windows(text: str) -> List[str]:
    """Sentences, with long ones cut into overlapping runs of a few words, so
    one line in a long entry isn't diluted."""
    step = WINDOW_WORDS // 2
    pieces = []
    for sentence in re.split(r"[.!?\n]+", text):
        words = sentence.split()
        if len(words) >= MIN_WORDS:
            pieces += [" ".join(words[i:i + WINDOW_WORDS]) for i in range(0, max(1, len(words) - step), step)]
    return pieces


def _long_enough(texts: Iterable[str]) -> List[str]:
    return [text for text in texts if len(text.split()) >= MIN_WORDS]


def read_moods(texts: Iterable[str]) -> List[str]:
    """The mood this writing most likely goes with, then a second one when it is
    nearly as likely. Empty when unsure."""
    texts = _long_enough(texts)
    if not texts:
        return []
    head = _heads()["mood"]
    scores = embed(texts) @ np.array(head["weights"]).T + np.array(head["bias"])
    odds = np.exp(scores - scores.max(axis=1, keepdims=True))
    chances = (odds / odds.sum(axis=1, keepdims=True)).mean(axis=0)
    first, second = np.argsort(chances)[::-1][:2]
    if chances[first] + chances[second] < MIN_MOOD_PROBABILITY:
        return []
    moods = [first, second] if chances[second] >= SECOND_MOOD_RATIO * chances[first] else [first]
    return [head["labels"][i] for i in moods]


@lru_cache(maxsize=1)
def _word_vectors(words):
    return embed([f"I feel {word}" for word in words])


def rank_words(texts: Iterable[str], words: Iterable[str], picked: Iterable[str] = ()) -> List[str]:
    """The feeling words, closest first. Words in `picked` already go with the
    student's answers, so they get a head start. With too little writing to go
    on, only those come back."""
    texts, words, picked = _long_enough(texts), tuple(words), list(picked)
    if not texts:
        return picked
    closeness = _word_vectors(words) @ embed(texts).mean(axis=0)
    closeness += [PICKED_HEAD_START * (word in picked) for word in words]
    return [words[i] for i in np.argsort(-closeness)]


def sounds_like_crisis(texts: Iterable[str]) -> bool:
    """A second look after the phrase list in safety.py. It can only add a
    flag; the phrase list's own flags always stand."""
    pieces = [piece for text in texts for piece in windows(text)]
    if not pieces:
        return False
    head = _heads()["crisis"]
    scores = embed(pieces) @ np.array(head["weights"]) + head["bias"]
    return bool((1 / (1 + np.exp(-scores))).max() >= CRISIS_PROBABILITY)
