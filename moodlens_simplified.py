"""
MoodLens Flask app.

Guided emotional check-in: multiple-choice questions, directed journaling,
and face and voice signals computed in the browser.

Check-in history is not stored by this app. Each check-in record is
returned to the browser, which keeps it in localStorage and sends it back
when the student opens their patterns page. Students who sign in also have
their records saved to Supabase, straight from the browser (see
public/static/js/account.js and supabase/moodlens.sql).
"""

import logging
import os
import secrets
from datetime import datetime

from flask import Flask, Response, jsonify, redirect, render_template, request, url_for
from werkzeug.exceptions import HTTPException

from src.core.emotion_detector import UnifiedEmotionDetector
from src.core.emotion_words import EMOTION_WORDS, MOOD_COLOUR, MOOD_LABELS
from src.core.face_signals import (
    InvalidFaceSignals,
    build_reflection,
    clean_face_signals,
    to_face_data,
)
from src.core import voice_signals as voice
from src.core.pattern_tracker import MAX_CHECK_INS, PatternTracker
from src.core.question_prompts import QuestionPrompts, topic_label
from src.core.recommendation_engine import RecommendationEngine
from src.core.safety import CRISIS_RESOURCES, EMERGENCY_FIRST, crisis_level
from src.core import word_suggestions
from src.core.word_library import WORD_SCRIPT, WORD_SCRIPT_VERSION, WORDS
from src.text_model import sounds_like_crisis

logging.basicConfig(
    level=os.environ.get("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("moodlens")

# Input limits
MAX_REQUEST_BYTES = 1 * 1024 * 1024  # 1 MB
MAX_JOURNAL_ENTRIES = 20
MAX_JOURNAL_CHARS = 5000
MAX_WORD_CHARS = 24
MAX_NOTE_CHARS = 2 * MAX_JOURNAL_CHARS + 1  # both answers of a guided check-in
MAX_DAYS = 365

# Visits and check-ins are only counted here, not on previews or a developer's computer.
COUNTED_HOSTS = {"trymoodlens.vercel.app", "mood-lens-lovat.vercel.app"}

# Static files live in public/static so Vercel's CDN serves them at /static/...
# (Vercel serves public/ directly); Flask serves the same files locally.
app = Flask(__name__, static_folder="public/static", static_url_path="/static")

_secret = os.environ.get("SECRET_KEY")
if not _secret:
    # Sessions aren't used for anything important yet, so a random key per
    # process is safe; set SECRET_KEY in production so it stays stable.
    _secret = secrets.token_hex(32)
    logger.warning("SECRET_KEY not set; using a random key for this process")
app.config.update(
    SECRET_KEY=_secret,
    MAX_CONTENT_LENGTH=MAX_REQUEST_BYTES,
    JSON_SORT_KEYS=False,
)

# Cheap to create; the text model loads on the first check-in that needs it.
emotion_detector = UnifiedEmotionDetector()
question_prompts = QuestionPrompts()
recommendation_engine = RecommendationEngine()


class BadRequest(ValueError):
    """Raised for invalid client input; becomes a 400 response."""


@app.errorhandler(BadRequest)
def handle_bad_request(error):
    return jsonify({"error": str(error)}), 400


@app.errorhandler(HTTPException)
def handle_http_error(error):
    if request.path.startswith("/api/"):
        return jsonify({"error": error.description}), error.code
    return error


@app.errorhandler(Exception)
def handle_unexpected_error(error):
    logger.exception("Unhandled error on %s", request.path)
    return jsonify({"error": "Something went wrong. Please try again."}), 500


def _json_body() -> dict:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise BadRequest("Request body must be a JSON object")
    return data


def _clean_initial_responses(raw) -> dict:
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise BadRequest("initial_responses must be an object")
    for question_id, response in raw.items():
        if not question_prompts.validate_initial_response(question_id, response):
            raise BadRequest(f"Invalid response for {question_id}")
    return raw


def _clean_journaling_responses(raw) -> dict:
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise BadRequest("journaling_responses must be an object")
    if len(raw) > MAX_JOURNAL_ENTRIES:
        raise BadRequest("Too many journaling responses")
    cleaned = {}
    for key, value in raw.items():
        if not isinstance(value, str):
            raise BadRequest("Journaling responses must be text")
        cleaned[str(key)[:50]] = value[:MAX_JOURNAL_CHARS]
    return cleaned


def _actions_for(mood: str) -> dict:
    actions = emotion_detector.get_actions_for_emotion(mood)
    return {
        f"{when}_actions": [recommendation_engine.format_action_for_ui(a) for a in actions[when]]
        for when in ("immediate", "short_term")
    }


def _parse_client_time(raw):
    """Parse the browser's local time (ISO string without offset)."""
    if not raw:
        return None
    try:
        parsed = datetime.fromisoformat(str(raw)[:32])
    except ValueError:
        return None
    return parsed.replace(tzinfo=None)


def _accounts_config():
    """Supabase settings for the browser, or None while accounts are switched off."""
    url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
    key = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "").strip()
    if not url or not key:
        return None
    # This key is sent to every visitor. A secret key here would open the whole database.
    if not key.startswith("sb_publishable_"):
        logger.error("SUPABASE_PUBLISHABLE_KEY must start with sb_publishable_; accounts are off")
        return None
    return {
        "url": url,
        "key": key,
        "library": url_for("static", filename="js/vendor/supabase-2.121.0.js"),
    }


# Pages look the same for everyone: check-ins and accounts are filled in by the browser.
PAGES = {"index", "check_in", "name_it", "words", "lesson", "wellbeing", "history", "account", "numbers", "privacy", "results"}


def _release():
    """A name for this version of the site on Vercel, or None elsewhere."""
    return os.environ.get("VERCEL_GIT_COMMIT_SHA", "")[:12] or None


@app.url_defaults
def version_static_files(endpoint, values):
    """Give each release its own addresses, so browsers can keep files and not ask again."""
    # The styles load the font by its plain address, so that one stays the same.
    if endpoint == "static" and _release() and not values["filename"].startswith("fonts/"):
        values["v"] = _release()


@app.after_request
def keep_pages_close(response):
    """Tabs open without waiting: the browser and Vercel's network keep the pages."""
    if _release() and request.endpoint in PAGES and response.status_code == 200:
        response.headers["Cache-Control"] = "public, max-age=300"
        # Vercel drops its copy when a new version goes live.
        response.headers["Vercel-CDN-Cache-Control"] = "max-age=86400"
    return response


@app.context_processor
def inject_shared():
    """Every page shows the "Get help now" sheet and knows whether accounts and AI are on."""
    return {
        "crisis_resources": EMERGENCY_FIRST,
        "accounts": _accounts_config(),
        "counting": request.host in COUNTED_HOSTS,
        "ai_available": word_suggestions.settings() is not None,
        "word_script_version": WORD_SCRIPT_VERSION,
    }


@app.after_request
def add_security_headers(response):
    """Pages can't be framed, and can only load from and send to these places."""
    accounts = _accounts_config()
    # The face reader comes from jsDelivr and Google (see face-analyzer.js).
    hosts = "https://cdn.jsdelivr.net"
    connect = f"{hosts} https://storage.googleapis.com" + (f" {accounts['url']}" if accounts else "")
    response.headers["Content-Security-Policy"] = "; ".join([
        "default-src 'self'",
        f"script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' {hosts}",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' blob:",
        f"connect-src 'self' {connect}",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ])
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=()"
    return response


@app.route("/")
def index():
    """Home page"""
    # Shared links from before the check-in had its own page.
    if "start" in request.args:
        return redirect("/check-in?start")
    return render_template(
        "home.html",
        emotion_words=EMOTION_WORDS,
        mood_labels=MOOD_LABELS,
        mood_colour=MOOD_COLOUR,
        word_count=len(WORDS),
    )


@app.route("/check-in")
def check_in():
    """The guided check-in, or naming it yourself"""
    return render_template(
        "check_in.html",
        mood_labels=MOOD_LABELS,
        mood_colour=MOOD_COLOUR,
        word_count=len(WORDS),
    )


@app.route("/name")
def name_it():
    """Check in by typing the word yourself"""
    return render_template("name.html")


@app.route("/words")
def words():
    """The word library"""
    return render_template("words.html")


@app.route("/lesson")
def lesson():
    """This week's lesson: two close words, side by side"""
    return render_template("lesson.html")


@app.route("/wellbeing")
def wellbeing():
    """The WHO-5 wellbeing check"""
    return render_template("wellbeing.html")


@app.route("/word-library.js")
def word_library_script():
    """The words and the crisis phrases, as one script the browser can keep."""
    # Pages ask for it with ?v=<hash>, so a changed library has a new address.
    return Response(
        WORD_SCRIPT, mimetype="text/javascript",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@app.route("/api/suggest-words", methods=["POST"])
def suggest_words():
    """Closer words for a named feeling. Students turn this on themselves."""
    data = _json_body()
    word, note = data.get("word"), data.get("note")
    if not isinstance(word, str) or not 0 < len(word) <= MAX_WORD_CHARS:
        raise BadRequest(f"word must be 1 to {MAX_WORD_CHARS} characters")
    if not isinstance(note, str) or not 0 < len(note) <= MAX_NOTE_CHARS:
        raise BadRequest(f"note must be 1 to {MAX_NOTE_CHARS} characters")
    if word_suggestions.settings() is None:
        return jsonify({"error": "Word suggestions are off."}), 503
    visitor = request.headers.get("X-Forwarded-For", request.remote_addr or "").split(",")[0].strip()
    if not word_suggestions.allow(visitor):
        return jsonify({"error": "Too many tries. Wait a few minutes."}), 429
    try:
        return jsonify(word_suggestions.suggest(word, note))
    except word_suggestions.AiUnavailable as error:
        # The message says what failed, never what the student wrote.
        logger.error("Word suggestions: %s", error)
        return jsonify({"error": "Word suggestions aren't available right now."}), 503


@app.route("/api/questions")
def get_questions():
    """Get initial categorization questions"""
    return jsonify({
        "questions": question_prompts.get_initial_questions(),
        "welcome_message": question_prompts.get_random_welcome(),
        "total_questions": question_prompts.get_initial_question_count(),
    })


@app.route("/api/journaling-prompts", methods=["POST"])
def get_journaling_prompts():
    """Get journaling prompts based on initial responses"""
    data = _json_body()
    initial_responses = _clean_initial_responses(data.get("responses"))
    emotion_category = question_prompts.determine_emotion_category(initial_responses)
    prompts = question_prompts.get_journaling_prompts(initial_responses)
    return jsonify({
        "emotion_category": emotion_category,
        "journaling_prompts": prompts,
        "total_prompts": len(prompts),
    })


@app.route("/api/voice-prompts")
def get_voice_prompts():
    """Get voice analysis prompts"""
    prompts = question_prompts.get_voice_prompts()
    return jsonify({"voice_prompts": prompts, "total_prompts": len(prompts)})


@app.route("/api/analyze", methods=["POST"])
def analyze_emotion():
    """Analyze emotion from answers, journaling and optional face/voice signals.

    Photos and audio are never uploaded. The browser analyzes them on-device
    and sends only numbers: expression scores in ``face_signals`` and speaking
    features (plus the student's own baseline) in ``voice_signals``.
    """
    data = _json_body()
    initial_responses = _clean_initial_responses(data.get("initial_responses"))
    journaling_responses = _clean_journaling_responses(data.get("journaling_responses"))
    try:
        face_signals = clean_face_signals(data.get("face_signals"))
    except InvalidFaceSignals as error:
        raise BadRequest(str(error))
    try:
        voice_input = voice.clean_voice_signals(data.get("voice_signals"))
    except voice.InvalidVoiceSignals as error:
        raise BadRequest(str(error))

    level = crisis_level(journaling_responses.values())
    if level == "none" and sounds_like_crisis(journaling_responses.values()):
        level = "crisis"
    crisis = level != "none"

    face_data = to_face_data(face_signals) if face_signals else None
    voice_data = voice.to_voice_data(voice_input) if voice_input else None
    emotion_result = emotion_detector.detect_emotion(
        initial_responses, journaling_responses, face_data, voice_data
    )
    face_reflection = (
        build_reflection(face_signals, emotion_result["emotion"], emotion_result["emotion_name"])
        if face_signals else None
    )
    voice_reflection = (
        voice.build_reflection(voice_input, emotion_result["emotion"], emotion_result["emotion_name"])
        if voice_input else None
    )

    # Only the multiple-choice answers go into the stored record, never the
    # journal text, so history stays small and less sensitive. What it was
    # about is kept once, under the same name as when a student names a feeling.
    check_in = PatternTracker.build_check_in(
        {**emotion_result, "indicators": emotion_result["answer_indicators"]},
        {question: answer for question, answer in initial_responses.items() if question != "topic"},
        timestamp=_parse_client_time(data.get("client_time")),
        face_mood=face_data["actionable_category"] if face_data else None,
        voice_mood=voice_data["actionable_category"] if voice_data else None,
        topic=topic_label(initial_responses),
    )

    confidence = emotion_result["confidence"]
    return jsonify({
        "emotion": emotion_result["emotion"],
        "emotion_name": emotion_result["emotion_name"],
        "emotion_emoji": emotion_result["emotion_emoji"],
        "confidence": confidence,
        # Set when a second mood scored about as high, so the page can offer both.
        "also_possible": emotion_result["also_possible"],
        "description": emotion_result["description"],
        "indicators": emotion_result["indicators"],
        # Ladder words, closest first: all of them if the student wrote something,
        # otherwise the few that go with their answers.
        "closest_words": emotion_result["closest_words"],
        **_actions_for(emotion_result["emotion"]),
        "face_reflection": face_reflection,
        "voice_reflection": voice_reflection,
        "crisis_detected": crisis,
        "crisis_resources": EMERGENCY_FIRST if level == "imminent" else CRISIS_RESOURCES if crisis else [],
        "check_in": check_in,
        "analysis_details": {
            "initial_questions_used": len(initial_responses),
            "journaling_responses_used": len(journaling_responses),
            "face_analyzed": face_signals is not None,
            "voice_analyzed": voice_input is not None,
            "confidence_level": "high" if confidence >= 0.5 else "medium" if confidence > 0.25 else "low",
        },
    })


@app.route("/api/emotion-words")
def get_emotion_words():
    """The emotion-word ladder: precise words for each broad mood, with the
    actions for that mood, so the page can follow the word the student picks."""
    return jsonify({
        "moods": [
            {
                "mood": mood, "label": MOOD_LABELS[mood], **_actions_for(mood),
                "words": [{**w, "step": WORDS[w["word"]]["card"]["actions"][0]} for w in words],
            }
            for mood, words in EMOTION_WORDS.items()
        ]
    })


@app.route("/api/action/<action_name>")
def get_action_details(action_name):
    """Get detailed information about a specific action"""
    details = recommendation_engine.get_action_details(action_name)
    type_info = recommendation_engine.get_action_type_info(details["type"])
    return jsonify({
        "name": action_name,
        "type": details["type"],
        "type_name": type_info["name"],
        "type_icon": type_info["icon"],
        "duration": details["duration"],
        "instructions": details["instructions"],
        "audio_guide": details["audio_guide"],
        "difficulty": details["difficulty"],
        "description": type_info["description"],
    })


@app.route("/api/audio-script/<script_type>")
def get_audio_script(script_type):
    """Get audio script for guided exercises"""
    scripts = {
        "breathing": recommendation_engine.get_breathing_audio_script,
        "grounding": recommendation_engine.get_grounding_audio_script,
        "body_scan": recommendation_engine.get_body_scan_audio_script,
    }
    if script_type not in scripts:
        return jsonify({"error": "Script type not found"}), 404
    return jsonify({"script": scripts[script_type](), "type": script_type})


@app.route("/api/patterns", methods=["POST"])
def get_patterns():
    """Summarize the check-ins the browser sends."""
    data = _json_body()
    check_ins = data.get("check_ins", [])
    if not isinstance(check_ins, list):
        raise BadRequest("check_ins must be a list")
    if len(check_ins) > MAX_CHECK_INS:
        check_ins = check_ins[-MAX_CHECK_INS:]
    days = data.get("days", 7)
    if not isinstance(days, int) or not 1 <= days <= MAX_DAYS:
        raise BadRequest(f"days must be a whole number from 1 to {MAX_DAYS}")

    tracker = PatternTracker.from_check_ins(check_ins)
    summary = tracker.get_pattern_summary(days, now=_parse_client_time(data.get("client_time")))
    return jsonify(summary)


@app.route("/api/emergency")
def get_emergency_resources():
    """Get emergency resources"""
    return jsonify(CRISIS_RESOURCES)


@app.route("/history")
def history():
    """Pattern history page"""
    word_moods = {word: entry["mood"] for word, entry in WORDS.items()}
    return render_template(
        "history.html", word_moods=word_moods, mood_colour=MOOD_COLOUR, mood_labels=MOOD_LABELS
    )


@app.route("/account")
def account():
    """Sign in, sign out, and manage saved data"""
    return render_template("account.html")


@app.route("/numbers")
def numbers():
    """Site totals. The page is empty until the site's owner signs in."""
    return render_template("numbers.html")


@app.route("/privacy")
def privacy():
    """Privacy policy. Google sign-in links here, so keep the address the same."""
    return render_template("privacy.html", contact_email=os.environ.get("CONTACT_EMAIL", "").strip())


@app.route("/results")
def results():
    """Results page"""
    return render_template("results.html")


@app.route("/health")
def health():
    """Health check endpoint"""
    return jsonify({"status": "healthy", "system": "MoodLens"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))
    debug = os.environ.get("FLASK_DEBUG") == "1"
    host = "0.0.0.0" if os.environ.get("HOST") == "0.0.0.0" else "127.0.0.1"
    print(f"MoodLens running at http://localhost:{port}")
    app.run(host=host, port=port, debug=debug)
