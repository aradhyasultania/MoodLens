# 🧠 MoodLens - AI-Powered Emotional Wellness Companion

[![Python](https://img.shields.io/badge/Python-3.9+-blue.svg)](https://www.python.org/downloads/)
[![Flask](https://img.shields.io/badge/Flask-2.0+-green.svg)](https://flask.palletsprojects.com/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**MoodLens** is a guided emotional check-in that helps students find the word for what they feel. It suggests a mood from four quick answers and what they write, adds face and voice as optional clues, and leaves the final word to them.

---

## Key Features

### Multimodal Emotion Detection
- **Facial Expression** - On-device body cues in the browser (MediaPipe): a smile, raised or lowered eyebrows, never a guessed emotion. The camera image never leaves the device
- **Voice Analysis** - Tone, pitch, and stress pattern detection with audio processing
- **Writing** - Word lists find feelings the student names, skipping negated, past and wished-for ones. When none is named, a small language model on the same server reads the situation, and stays quiet when unsure
- **Combining** - Answers and writing decide; face and voice can only settle a near tie

### Interactive User Experience
- **7-Step Guided Check-in** - Structured emotional wellness assessment
- **Real-time Camera Capture** - HTML5 MediaDevices API with circular preview
- **Voice Recording & Playback** - WebRTC audio capture with instant replay
- **Custom Modal System** - Beautiful, animated modals (no generic alerts)
- **10+ Interactive Action Guides** - Breathing exercises, grounding techniques, body scans

### Pattern Recognition & Insights
- **Time-Series Analysis** - Historical emotion tracking with JSON persistence
- **Trend Analysis** - Weekly/monthly emotional patterns
- **40+ Personalized Recommendations** - Context-aware wellness interventions

---

## Tech Stack

### Backend
- **Python 3.10+** - Core language
- **Flask** - Web framework
- **ONNX Runtime** - Runs the text model (bge-small-en-v1.5, 34 MB) on the server; see `training/`
- **MediaPipe Face Landmarker** - On-device face cues in the browser
- **Web Audio API** - On-device voice measurements

### Frontend
- **HTML5** - Semantic markup
- **CSS3** - Modern styling with animations
- **Vanilla JavaScript** - No framework dependencies
- **Canvas API** - Image processing
- **MediaDevices API** - Camera & microphone access
- **WebRTC** - Real-time audio/video

### Data & Storage
- **JSON** - Time-series data persistence
- **Pattern Recognition** - Custom correlation algorithms
- **Caching** - Response optimization

---

## Project Architecture

```
moodlens-project/
├── moodlens_simplified.py      # Main Flask application (entry point)
├── run.sh                      # Quick launch script
│
├── src/                        # Source code modules
│   ├── core/                   # Core business logic
│   │   ├── emotion_detector.py      # Multimodal emotion detection
│   │   ├── question_prompts.py      # Questions & journaling
│   │   ├── recommendation_engine.py # Wellness recommendations
│   │   └── pattern_tracker.py       # Historical tracking
│   │
│   ├── analysis/               # Analysis modules
│   │   └── advanced_text_analysis.py # Text sentiment (optional, ML)
│   │
│   └── utils/                  # Utility functions
│
├── templates/                  # Frontend HTML
│   ├── check_in.html
│   ├── history.html
│   └── results.html
│
├── static/                     # Static assets (CSS/JS/images)
├── tests/                      # Test suite
└── docs/                       # Documentation
```

---

## Getting Started

### Prerequisites
- Python 3.10 or higher
- A webcam and microphone are optional

### Run locally

```bash
git clone https://github.com/aradhyasultania/moodlens.git
cd moodlens
python3 -m venv moodlens-env
source moodlens-env/bin/activate      # Windows: moodlens-env\Scripts\activate
pip install -r requirements.txt
./run.sh                              # or: python moodlens_simplified.py
```

Then open http://localhost:5001.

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

---

## Privacy

- Without an account, check-in history is stored **only in the student's browser** (`localStorage`). The Flask server keeps no history; the Patterns page sends the browser's records to `/api/patterns` to be summarized and nothing is saved.
- Students who sign in are asked first (18 or older, and a clear yes; kept as `agreed` in their Supabase user details). Then their check-in records are also saved to Supabase: answers, chosen word, topic, whether naming it helped, wellbeing scores, face and voice moods, usual-voice numbers and which actions helped. Database rules let each student reach only their own rows. Signing out clears the browser's copy, and deleting an account deletes its rows. The project owner can technically open the database.
- Journal text is analyzed on MoodLens's own server, never sent to an outside AI service, and never stored, even in the browser record.
- When a student names a feeling themselves, their note and any word MoodLens doesn't know stay in the browser: they are left out of accounts and out of what the Patterns page sends. The one exception is AI word suggestions, which are off until the student turns them on; then the word and note go through MoodLens to Cloudflare Workers AI, and MoodLens doesn't store them.
- "Share anonymous counts" is off until the student turns it on. It sends a random id, the number of check-ins and the number of different words.
- Photos are never uploaded. The face model runs in the browser on a few camera frames, and only three averaged measurements (e.g. `{"smile": 0.6, "brows_raised": 0.1, "brows_lowered": 0}`) are sent. The model (~8 MB with its runtime) downloads once and is cached by the browser.
- Voice recordings are not uploaded either. The browser measures pitch, pitch movement, loudness, pace and pauses (Web Audio API) and sends only those numbers. After 3 check-ins with voice, it compares the student with **their own** usual voice rather than general averages.
- If journaling contains crisis language, the results page shows crisis resources (988, Crisis Text Line, findahelpline.com) at the top.

---

## Usage

### Emotional Check-in Flow

1. **Initial Questions** - Answer 4 quick categorization questions
2. **Journaling Prompts** - Write responses to context-specific prompts
3. **Voice Analysis** (Optional) - Record voice samples for tone analysis
4. **Face Capture** (Optional) - Capture facial expression
5. **Analysis** - Scores the answers and writing across 8 moods
6. **Results** - A first guess with the words and answers behind it, then pick the word that fits
7. **Actions** - Access personalized wellness recommendations

### Name It Yourself, Words and Lessons

- **Name it yourself** (`/name`) - Type the feeling. Broad words lead to closer ones, then a topic, a note, and one sourced thing to try
- **Words** (`/words`) - Every word MoodLens has, grouped by mood, with its meaning, an example and close words. The 30 in `content/emotions.json` also say how it feels and what can help
- **Weekly lesson** (`/lesson`) - The word used most this week beside a close one, with the student's own days
- **Wellbeing check** (`/wellbeing`) - The five WHO-5 questions, suggested in weeks 1, 3 and 6
- **Settings** (`/account`) - AI suggestions, anonymous counts, a campus counseling number, download and delete

### Naming Your Feelings

After each check-in MoodLens treats its result as a first guess, not a verdict:
- **Word ladder:** pick the precise word that fits ("lonely", "insecure", "drained"...) from the detected mood or any other. Your word, not the guess, is what your history records.
- **Mirror cards:** what your face and voice showed, with a prompt when they differ from your words.
- **Action guides:** every suggested action opens step-by-step instructions and asks "did this help?"
- **Patterns:** your most-used words, how often your words matched your face and voice, and which actions actually help you.

### Pattern Tracking

- Navigate to **"View Patterns"** to see historical data
- Toggle between 7 days / 2 weeks / 1 month views
- View how often you felt each mood, times of day that differ, and what helped
- Get personalized insights based on patterns

### Interactive Actions

Click any action to see:
- Detailed explanation ("What is it?")
- Step-by-step instructions ("How to do it:")
- Benefits and why it works
- Guided exercises (breathing, grounding, etc.)

---

## Testing

```bash
pip install -r requirements-dev.txt
python -m pytest
node --test tests/js/*.test.js   # voice feature extraction
```

CI runs the tests on Python 3.10, 3.12 and 3.13 and builds and smoke-tests the Docker image on every pull request.

---

## Performance Metrics

- **Page Load Time**: <500ms (95% improvement from initial infinite spinner)
- **Modalities Supported**: 3 (facial, voice, text)
- **Emotions Tracked**: 8 (anxious, sad, frustrated, overwhelmed, calm, happy, neutral, tired)
- **Action Recommendations**: 40+ contextual interventions
- **Pattern Analysis**: 10+ emotional indicators

---

## UI/UX Features

### Design Philosophy
- **Color Palette**: Soft Blue (#A8DADC), Sage Green (#B7C9A9), Warm Coral (#F4B9B2)
- **Mobile-First**: Responsive design for all screen sizes
- **Animations**: Smooth transitions and loading states
- **Accessibility**: Clear typography and semantic HTML

### Key Components
- Circular camera preview (300x300px)
- Custom modal system with fade-in/slide-up animations
- Progress bar for multi-step flow
- Interactive time-series charts
- Emoji-based emotion indicators

---

## Configuration

### Mood Scoring
The points for each answer and the feeling phrases are in `src/core/mood_scoring.py`. Each feeling phrase is worth 3 points (at most 9 per mood); face and voice add at most 1 point each.

### Model Configuration
- **Face Model**: `Xenova/facial_emotions_image_detection` (ViT, 8-bit quantized ONNX, runs in the browser)

---

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Main check-in interface |
| `/api/questions` | GET | Get initial questions |
| `/api/journaling-prompts` | POST | Get context-specific prompts |
| `/api/voice-prompts` | GET | Get voice analysis prompts |
| `/api/analyze` | POST | Analyze emotional data |
| `/api/action/<name>` | GET | Get action guide details |
| `/api/patterns` | POST | Summarize check-ins sent from the browser |
| `/api/emergency` | GET | Crisis resources |
| `/history` | GET | Pattern tracking dashboard |
| `/privacy` | GET | Privacy policy. Update it whenever what is collected or saved changes |
| `/account` | GET | Sign in, sign out, download or delete data |
| `/health` | GET | System health check |

---

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## Acknowledgments

- **Hugging Face** - Pre-trained transformer models
- **transformers.js** - In-browser ML
- **Flask** - Web framework
- **PyTorch** - Deep learning framework

---

## Contact

**Project Link**: [https://github.com/aradhyasultania/MoodLens](https://github.com/aradhyasultania/MoodLens)

---

## Future Enhancements

- [ ] Mobile app (React Native/Flutter)
- [ ] Advanced NLP for journaling (GPT integration)
- [ ] Export reports (PDF/CSV)
- [ ] Social features (community support)
- [ ] Therapist dashboard
- [ ] Multi-language support

---



