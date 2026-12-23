# MoodLens

[![CI](https://github.com/aradhyasultania/moodlens/actions/workflows/ci.yml/badge.svg)](https://github.com/aradhyasultania/moodlens/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

MoodLens helps college students find the word for what they feel, so "I'm fine" can become something more exact, like "swamped" or "left out". It suggests a direction from a few quick answers and a little writing. The student always picks the word.

**Try it: [trymoodlens.vercel.app](https://trymoodlens.vercel.app)**. It's free and works without an account.

> **MoodLens isn't a diagnosis or a replacement for care.** If you might hurt yourself, call or text 988 in the US, or find a line in your country at [findahelpline.com](https://findahelpline.com). "Get help now" is at the top of every page in the app.

## What you can do

- **Guided check-in** (`/`): answer four questions, write a little, and add your voice or face if you like. MoodLens suggests a mood, shows which answers and words led to it, and offers closer words to choose from.
- **Name it yourself** (`/name`): already have a word? Type it. Broad words lead to closer ones, then you can say what it's about, add a note, and get one thing to try, with its source.
- **Words** (`/words`): a library of feeling words, each with its meaning and an everyday example. Full cards also show how close words differ and what can help.
- **Patterns** (`/history`): your last four weeks at a glance, the words you use most, how often they matched your face and voice, and which actions helped you.
- **Weekly lesson** (`/lesson`): the word you used most this week beside a close one, with your own days to look back at.
- **Wellbeing check** (`/wellbeing`): the five WHO-5 questions, suggested in weeks 1, 3 and 6. A low score points to support.
- **Tools** (`/results`): breathing, grounding and other short resets.
- **Account and settings** (`/account`): optional sign-in to see your history on any device, a campus counseling number, and buttons to download or delete your data.

## How it suggests a mood

1. **Answers.** Each of the four answers gives points to some of eight moods: anxious, sad, frustrated, overwhelmed, calm, happy, neutral and tired.
2. **Writing.** Word lists look for feelings you name, and skip ones that are negated, in the past, wished for, or about someone else. If you name none, a small language model on MoodLens's own server reads the situation instead, and says nothing when it's unsure.
3. **Voice and face, if you use them.** The browser measures things like pace and pitch, or a smile and raised eyebrows. They add at most one point each, so they can settle a near tie but not overrule what you said. MoodLens doesn't claim to read emotions from a face or voice.

When two moods are nearly tied, MoodLens offers both.

### What it gets wrong

- On two public sets of situations written by real people, the text model's first suggestion was right 68% and 58% of the time. That's why the result is a first guess and not a verdict.
- The crisis check looks for phrases and uses a small model to catch more. It still missed half of the posts from a suicide support forum that we tested it on, and **no counselor has reviewed it**. Nobody is alerted when it finds something. It only shows support lines.
- The example sentences used for training were written by Claude, not by students.

[training/README.md](training/README.md) has the full numbers, data sources and licenses.

## Privacy

The [privacy page](https://trymoodlens.vercel.app/privacy) is the full version. In short:

- **Photos and recordings never leave the device.** The browser reads them and sends only a few numbers.
- **Writing in a guided check-in** goes to MoodLens's own server to be read, and isn't saved.
- **Without an account,** history stays in the browser (`localStorage`). Opening Patterns sends it to the server to be summarized, without notes or words MoodLens doesn't know, and it isn't saved there.
- **With an account** (18 or older, and only after agreeing), check-ins, wellbeing scores and usual-voice numbers are also saved in Supabase. Notes and anything else the student writes are not. Database rules let each student reach only their own rows, but the project owner could technically open the database.
- **AI word suggestions** are off until the student turns them on. Then the word and note from "Name it yourself" go through MoodLens to Cloudflare Workers AI. MoodLens doesn't store them.
- **Anonymous counts** are off until the student turns them on. They hold a random id, the number of check-ins and the number of different words.

## Built with

- **Server:** Python and Flask. It has no database of its own.
- **Pages:** HTML, CSS and plain JavaScript, with no build step.
- **Text model:** [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) (34 MB) with two small classifiers, run with ONNX Runtime.
- **Face:** MediaPipe Face Landmarker, in the browser. About 8 MB downloads the first time.
- **Voice:** the Web Audio API, in the browser.
- **Accounts (optional):** Supabase, with Google, GitHub or email sign-in.
- **AI word suggestions (optional):** Gemma on Cloudflare Workers AI.

## Run it yourself

You need Python 3.10 or newer. A webcam and microphone are optional.

```bash
git clone https://github.com/aradhyasultania/moodlens.git
cd moodlens
python3 -m venv moodlens-env
source moodlens-env/bin/activate      # Windows: moodlens-env\Scripts\activate
pip install -r requirements.txt
python moodlens_simplified.py
```

Then open http://localhost:5001. No keys are needed: accounts and AI suggestions stay hidden until you set them up.

Settings come from environment variables:

| Variable | Default | Purpose |
|----------|---------|---------|
| `SECRET_KEY` | random per process | Flask secret key. Set it in production. |
| `PORT` | `5001` | Port for `python moodlens_simplified.py` |
| `FLASK_DEBUG` | off | Set to `1` for the Flask debugger (never in production) |
| `HOST` | `127.0.0.1` | Set to `0.0.0.0` to listen on all interfaces |
| `SUPABASE_URL` | none | Supabase project URL. Accounts stay hidden until this and the next one are set. |
| `SUPABASE_PUBLISHABLE_KEY` | none | Starts with `sb_publishable_`. Never use a secret key here: this one is sent to every visitor. |
| `CLOUDFLARE_ACCOUNT_ID` | none | Cloudflare account for the optional AI word suggestions. The option stays hidden until this and the next one are set. |
| `CLOUDFLARE_API_TOKEN` | none | A token with the Workers AI permission. It stays on the server. |
| `CONTACT_EMAIL` | none | Shown publicly on the privacy page |

Setup for accounts is in [docs/accounts.md](docs/accounts.md).

### Run with Docker

```bash
docker build -t moodlens .
docker run -p 8000:8000 -e SECRET_KEY=change-me moodlens
```

### Deploy to Vercel (free)

The Flask app keeps no data, so it runs as a single Vercel Function. `app.py` is the entrypoint, `vercel.json` holds the function settings, and files in `public/` are served from Vercel's CDN.

1. Sign in at [vercel.com](https://vercel.com) with GitHub (the free Hobby plan is enough).
2. Choose **Add New → Project**, import this repository, and keep the detected settings.
3. Under **Environment Variables**, add `SECRET_KEY` with a long random value (e.g. the output of `python -c "import secrets; print(secrets.token_hex(32))"`).
4. Select **Deploy**. Every push to `main` then redeploys automatically, and pull requests get preview links.

### Deploy to Render (alternative)

The repo also includes a `render.yaml` Blueprint and a `Dockerfile`. In Render choose **New → Blueprint** and pick this repository.

## Tests

```bash
pip install -r requirements-dev.txt
python -m pytest
node --test tests/js/*.test.js
```

CI runs these on every pull request, on Python 3.10, 3.12 and 3.13, and also builds and starts the Docker image.

## Where things are

```
moodlens_simplified.py   The Flask app: every page and API route
app.py                   Entrypoint for Vercel
content/emotions.json    Word cards for the library
src/core/                Scoring, questions, words, actions, patterns, crisis phrases
src/text_model/          The text model and its classifiers
src/analysis/            Older code the app no longer uses
src/utils/               Older code the app no longer uses
templates/               Pages
public/static/           CSS, JavaScript and fonts
supabase/moodlens.sql    Database tables and access rules for accounts
training/                Training script, examples and measured results
tests/                   Python and JavaScript tests
docs/accounts.md         How to turn on accounts
```

Good to know before changing something:

- Points for each answer and the feeling phrases are in `src/core/mood_scoring.py`. Crisis phrases are in `src/core/safety.py`, and the browser and server share that list.
- If you change what is collected, sent or saved, update `templates/privacy.html` and its date too.
- A page can only load from or send to the hosts listed in `add_security_headers` in `moodlens_simplified.py`.
- Keep MediaPipe at the pinned version. From 1.0.0 it sends usage metrics to Google.

### API

| Endpoint | Method | What it does |
|----------|--------|--------------|
| `/api/questions` | GET | The four opening questions |
| `/api/journaling-prompts` | POST | Writing prompts that follow from the answers |
| `/api/voice-prompts` | GET | Lines to say out loud |
| `/api/analyze` | POST | Suggests a mood and checks for crisis language |
| `/api/emotion-words` | GET | Words for each mood, with actions |
| `/api/suggest-words` | POST | Optional AI word suggestions |
| `/api/action/<name>` | GET | Steps for one action |
| `/api/audio-script/<type>` | GET | Script for `breathing`, `grounding` or `body_scan` |
| `/api/patterns` | POST | Summarizes check-ins sent from the browser |
| `/api/emergency` | GET | Crisis resources |
| `/health` | GET | Health check |

## Contributing

Issues and pull requests are welcome. Please run the tests first.

## License

[MIT](LICENSE). The text model is MIT too, and the bundled fonts are under the [SIL Open Font License](public/static/fonts/OFL.txt).
