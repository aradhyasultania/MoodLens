# Developer notes

How MoodLens works inside, its settings, and how to deploy it. To run it on your computer, start with the [README](../README.md#run-it-yourself).

## How it suggests a mood

1. **Answers.** The line you recognize yourself in (question 4) counts most toward one of eight moods: anxious, sad, frustrated, overwhelmed, calm, happy, neutral and tired. How you feel overall and your energy settle what it leaves open. What it's about doesn't change the mood, but together with the line it moves a few words to the front.
2. **Writing.** Word lists look for feelings you name, and skip ones that are negated, in the past, wished for, or about someone else. If you name none, a small language model on MoodLens's own server reads the situation instead, and says nothing when it's unsure.
3. **Voice and face, if you use them.** The browser measures things like pace and pitch, or a smile and raised eyebrows. They add at most one point each, so they can settle a near tie but not overrule what you said. MoodLens doesn't claim to read emotions from a face or voice.

When two moods are nearly tied, MoodLens offers both.

How the text model was trained and tested is in [training/README.md](../training/README.md).

## Built with

- **Server:** Python and Flask. It has no database of its own.
- **Pages:** HTML, CSS and plain JavaScript, with no build step.
- **Text model:** [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) (34 MB) with two small classifiers, run with ONNX Runtime.
- **Face:** MediaPipe Face Landmarker, in the browser. About 8 MB downloads the first time.
- **Voice:** the Web Audio API, in the browser.
- **Accounts (optional):** Supabase, with Google, GitHub or email sign-in.
- **AI word suggestions and an extra crisis check (optional):** Gemma on Cloudflare Workers AI.

## Settings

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

Setup for accounts is in [accounts.md](accounts.md).

## Run with Docker

```bash
docker build -t moodlens .
docker run -p 8000:8000 -e SECRET_KEY=change-me moodlens
```

## Deploy to Vercel (free)

The Flask app keeps no data, so it runs as a single Vercel Function. `app.py` is the entrypoint, `vercel.json` holds the function settings, and files in `public/` are served from Vercel's CDN.

1. Sign in at [vercel.com](https://vercel.com) with GitHub (the free Hobby plan is enough).
2. Choose **Add New → Project**, import this repository, and keep the detected settings.
3. Under **Environment Variables**, add `SECRET_KEY` with a long random value (e.g. the output of `python -c "import secrets; print(secrets.token_hex(32))"`).
4. Select **Deploy**. Every push to `main` then redeploys automatically, and pull requests get preview links.

## Deploy to Render (alternative)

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
docs/                    These notes, and how to turn on accounts
```

Good to know before changing something:

- Points for each answer and the feeling phrases are in `src/core/mood_scoring.py`. Crisis phrases are in `src/core/safety.py`, and the browser and server share that list.
- If you change what is collected, sent or saved, update `templates/privacy.html` and its date too.
- A page can only load from or send to the hosts listed in `add_security_headers` in `moodlens_simplified.py`.
- Keep MediaPipe at the pinned version. From 1.0.0 it sends usage metrics to Google.

## API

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
