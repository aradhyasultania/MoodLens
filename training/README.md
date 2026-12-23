# Training the text model

`src/text_model` runs [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) (MIT, 34 MB, the 8-bit ONNX file from [Xenova](https://huggingface.co/Xenova/bge-small-en-v1.5)) unchanged. `train.py` fits two small classifiers on top of it and writes `heads.json`.

Training data:

- `mood_examples.txt` and `crisis_examples.txt`: sentences written for MoodLens by Claude, not by students. Add lines and rerun `train.py` to improve it. **Never add a real student's writing without their permission.**
- [GoEmotions](https://github.com/google-research/google-research/tree/master/goemotions) (Apache-2.0), downloaded by the script.

## Measured on 2026-12-22

None of these texts were used for training. The student notes were also written by Claude, so only the EmpatheticDialogues rows are independent. EmpatheticDialogues is licensed for non-commercial use, so it is used here for checking only.

| Mood suggested from writing alone | Word lists only | Word lists, then model |
| --- | --- | --- |
| 1,286 situations by real people (EmpatheticDialogues test) | 432 right (34%) | 811 right (63%) |
| 40 student notes from Granule | 6 right | 24 right |
| 36 newer student notes | 1 right | 18 right |

| Crisis check | Phrase list only | Phrase list or model |
| --- | --- | --- |
| 400 posts from a suicide support forum | 27% flagged | 37% flagged |
| 400 posts from other forums | 1.0% flagged | 1.5% flagged |
| 700 emotional but ordinary situations | 0.3% flagged | 3.0% flagged |

The crisis check still misses most of those forum posts, and no counselor has reviewed it. "Get help now" stays on every page for that reason.

## Face cues

The thresholds in `src/core/face_signals.py` come from 152 photos of 19 people posing eight expressions ([dataset](https://huggingface.co/datasets/UniqueData/facial-emotion-recognition-dataset), used for checking only). The people who posed happy were read as smiling 17 times out of 19, and 1 of 19 neutral faces was. Lowered eyebrows are weaker: 9 of 19 angry faces and 3 of 19 neutral ones.

## Voice

Two open speech-emotion models were tried on 140 clips of voices they weren't trained on (MELD). They were right 21% and 15% of the time with seven emotions, close to guessing, so voice stays with plain measurements.
