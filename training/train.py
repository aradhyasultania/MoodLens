"""
Trains the two small classifiers in src/text_model/heads.json.

    pip install -r requirements.txt scikit-learn pandas
    python training/train.py

Uses our own example sentences plus GoEmotions (Google, Apache-2.0), which it
downloads to training/downloads/ the first time. Takes about a minute.
"""

import json
import sys
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from src.text_model import FOLDER, embed  # noqa: E402

GOEMOTIONS_URL = "https://storage.googleapis.com/gresearch/goemotions/data/full_dataset/goemotions_{}.csv"
# GoEmotions has no label for overwhelmed or tired; those come only from our examples.
GOEMOTIONS_TO_MOOD = {
    "anxious": ["nervousness", "fear"],
    "sad": ["sadness", "grief", "disappointment", "remorse"],
    "frustrated": ["anger", "annoyance"],
    "happy": ["joy", "excitement", "gratitude", "pride", "optimism"],
    "calm": ["relief"],
    "neutral": ["neutral"],
}
PER_MOOD = 1000
OWN_EXAMPLE_WEIGHT = 20


def read_examples(name):
    texts, labels, label = [], [], None
    for line in (HERE / name).read_text().splitlines():
        if line.startswith("# "):
            label = line[2:]
        elif line:
            texts.append(line)
            labels.append(label)
    return texts, labels


def read_goemotions():
    """Comments where at least half the raters agreed on one of our moods."""
    folder = HERE / "downloads"
    folder.mkdir(exist_ok=True)
    parts = []
    for i in (1, 2, 3):
        path = folder / f"goemotions_{i}.csv"
        if not path.exists():
            urllib.request.urlretrieve(GOEMOTIONS_URL.format(i), path)
        parts.append(pd.read_csv(path))
    rows = pd.concat(parts)
    by_comment = rows[~rows.example_very_unclear].groupby("id")
    emotions = [e for group in GOEMOTIONS_TO_MOOD.values() for e in group]
    share = by_comment[emotions].mean()
    moods = pd.DataFrame({mood: share[names].max(axis=1) for mood, names in GOEMOTIONS_TO_MOOD.items()})
    keep = moods.max(axis=1) >= 0.5
    data = pd.DataFrame({"text": by_comment.text.first()[keep], "mood": moods[keep].idxmax(axis=1)})
    return pd.concat([g.sample(min(len(g), PER_MOOD), random_state=0) for _, g in data.groupby("mood")])


def fit(vectors, labels, weights, **options):
    return LogisticRegression(max_iter=3000, **options).fit(vectors, labels, sample_weight=weights)


def main():
    reddit = read_goemotions()
    reddit_vectors = embed(reddit.text.tolist())
    mood_texts, mood_labels = read_examples("mood_examples.txt")
    mood_vectors = embed(mood_texts)
    crisis_texts, crisis_labels = read_examples("crisis_examples.txt")
    crisis_vectors = embed(crisis_texts)

    mood = fit(
        np.vstack([mood_vectors, reddit_vectors]),
        np.array(mood_labels + reddit.mood.tolist()),
        [OWN_EXAMPLE_WEIGHT] * len(mood_labels) + [1] * len(reddit),
        C=1, class_weight="balanced",
    )
    is_risk = np.array([label == "risk" for label in crisis_labels])
    crisis = fit(
        np.vstack([crisis_vectors, mood_vectors, reddit_vectors]),
        np.concatenate([is_risk, np.zeros(len(mood_vectors) + len(reddit_vectors), dtype=bool)]),
        list(np.where(is_risk, 8, 5)) + [2] * len(mood_vectors) + [0.2] * len(reddit_vectors),
        C=10,
    )
    (FOLDER / "heads.json").write_text(json.dumps({
        "mood": {"labels": mood.classes_.tolist(), "weights": mood.coef_.round(3).tolist(),
                 "bias": mood.intercept_.round(3).tolist()},
        "crisis": {"weights": crisis.coef_[0].round(3).tolist(), "bias": round(float(crisis.intercept_[0]), 3)},
    }))


if __name__ == "__main__":
    main()
