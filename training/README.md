# Training the text model

`src/text_model` runs [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) (MIT, 34 MB, the 8-bit ONNX file from [Xenova](https://huggingface.co/Xenova/bge-small-en-v1.5)) unchanged. `train.py` fits two small classifiers on top of it and writes `heads.json`.

Training data:

- `mood_examples.txt` and `crisis_examples.txt`: sentences written for MoodLens by Claude, not by students. Add lines and rerun `train.py` to improve it. **Never add a real student's writing without their permission.**
- [GoEmotions](https://github.com/google-research/google-research/tree/master/goemotions) (Apache-2.0), downloaded by the script.

## Measured on 2026-12-23

None of these texts were used for training or for choosing settings. The student notes were written by Claude, so only the first two rows are independent. EmpatheticDialogues is for non-commercial use and the ISEAR copy has no clear license, so both are used here for checking only.

| Mood suggested from writing alone | Before | First suggestion now | One of the moods shown now |
| --- | --- | --- | --- |
| 1,286 situations by real people (EmpatheticDialogues test) | 815 right (63%) | 880 (68%) | 955 (74%) |
| 1,000 situations by real people (ISEAR) | 509 right (51%) | 579 (58%) | 663 (66%) |
| 124 student notes | 67 right (54%) | 83 (67%) | 97 (78%) |

The page now shows a second mood when it is nearly as likely, which happens for about one text in four. That is a hint, not better reading, so compare "Before" with "First suggestion now" to see what the new examples gave. Writing about frustration improved most (41% to 50%, and 37% to 48%, on the first suggestion). Calm writing got worse (41% to 34% of 76), and it is mostly mistaken for happy.

Two extra emotion models were tried on top (68 MB and 30 MB). The better one added about 3 points on development texts, which wasn't worth tripling the download.

| Crisis check | Phrase list only | Before | Now |
| --- | --- | --- | --- |
| 300 posts from a suicide support forum | 86 flagged (29%) | 123 (41%) | 149 (50%) |
| 300 posts from other forums | 6 flagged | 6 | 7 (2.3%) |
| 500 emotional but ordinary situations (EmpatheticDialogues) | 1 flagged | 17 | 18 (3.6%) |
| 500 emotional but ordinary situations (ISEAR) | 2 flagged | 16 | 22 (4.4%) |

The crisis check still misses half of those forum posts, and no counselor has reviewed it. "Get help now" stays on every page for that reason.

The word marked "Maybe closest to what you wrote" was the right one of six for 56% of 520 situations, and in the first two for 78%. In the fixed order used before, those were 31% and 54%.

### Do the four questions lead to a fitting word?

Checked on the 96 everyday situations on the ladder words' cards, using each one's answers and its text as the writing. Claude wrote both the situations and the answers, so this says the parts work together. It doesn't say how often a student will find a fitting word.

| | Right mood offered | Right word first in its group | In the first two |
| --- | --- | --- | --- |
| Fixed order, if the mood were always right | 96 | 16 | 32 |
| Answers only | 85 | 32 | 51 |
| Writing only | 43 | 24 | 31 |
| Answers and writing | 85 | 41 | 61 |

The head start for words that go with the answers (0.03), and the 5 points for the line picked in question 4, were chosen on these same 96.

## Face cues

The thresholds in `src/core/face_signals.py` come from 152 photos of 19 people posing eight expressions ([dataset](https://huggingface.co/datasets/UniqueData/facial-emotion-recognition-dataset), used for checking only). The people who posed happy were read as smiling 17 times out of 19, and 1 of 19 neutral faces was. Lowered eyebrows are weaker: 9 of 19 angry faces and 3 of 19 neutral ones.

## Voice

Two open speech-emotion models were tried on 140 clips of voices they weren't trained on (MELD). They were right 21% and 15% of the time with seven emotions, close to guessing, so voice stays with plain measurements.
