#!/bin/bash
# MoodLens launcher for local development
set -e
cd "$(dirname "$0")"

if [ -d moodlens-env ]; then
    source moodlens-env/bin/activate
fi

export PYTHONPATH=.
python moodlens_simplified.py
