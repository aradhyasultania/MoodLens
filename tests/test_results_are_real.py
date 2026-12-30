"""Results must follow what the student said: their answers, their words, their history."""

import itertools

import pytest

from moodlens_simplified import app
from src.core.emotion_words import EMOTION_WORDS
from src.core.mood_scoring import ANSWER_POINTS, ANSWER_WORDS, MOODS, find_feelings
from src.core.question_prompts import THOUGHTS, QuestionPrompts
from src.core.safety import detect_crisis_language


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def answers(overall, energy, *lines, topic="unsure"):
    """Answers as the page sends them. `lines` are the values picked in question 4."""
    picked = {q: line for line in lines for q, options in THOUGHTS.items() if line in ANSWER_POINTS[q]}
    return {"overall": overall, "energy_level": energy, "topic": topic, **picked}


def lines_after(overall):
    """Every way to answer question 4 after this answer to question 1."""
    question = QuestionPrompts().get_initial_questions()[-1]
    lists = question["lists_after"][overall]
    for combo in itertools.product(*(question["lists"][q] for q in lists)):
        picked = dict(zip(lists, (option["value"] for option in combo)))
        opened = [option["opens"] for option in combo if "opens" in option]
        if any(option.get("only_for", overall) != overall for option in combo):
            continue
        if opened:
            for option in question["lists"][opened[0]]:
                yield {**picked, opened[0]: option["value"]}
        else:
            yield picked


ALL_ANSWERS = [
    {"overall": overall, "energy_level": energy, **picked}
    for overall in ("good", "okay", "bad", "mixed", "unsure")
    for energy in ("high", "moderate", "low", "unsure")
    for picked in lines_after(overall)
]


def analyze(client, initial, text="", prompt="q1", **extra):
    resp = client.post("/api/analyze", json={
        "initial_responses": initial, "journaling_responses": {prompt: text}, **extra,
    })
    assert resp.status_code == 200
    return resp.get_json()


# --- answers ---

def test_every_mood_can_be_reached_from_the_questions(client):
    assert {analyze(client, a)["emotion"] for a in ALL_ANSWERS} == set(MOODS)


def test_the_mood_colour_while_writing_matches_the_result(client):
    for initial in ALL_ANSWERS:
        prompts = client.post("/api/journaling-prompts", json={"responses": initial}).get_json()
        assert prompts["emotion_category"] == analyze(client, initial)["emotion"]


def test_the_page_and_the_scores_offer_the_same_answers():
    offered = QuestionPrompts().answer_options
    for question, scored in ANSWER_POINTS.items():
        unscored = {option["value"] for option in offered[question]} - set(scored)
        assert unscored <= {"unsure", "mixed", "moderate"}
        assert set(scored) <= {option["value"] for option in offered[question]}


@pytest.mark.parametrize("lines,mood", [
    (("bad", "go_wrong"), "anxious"), (("bad", "too_much"), "overwhelmed"), (("bad", "unfair"), "frustrated"),
    (("bad", "loss"), "sad"), (("bad", "exhausted"), "tired"), (("bad", "flat"), "neutral"),
    (("good", "proud"), "happy"), (("good", "relaxed"), "calm"),
    (("okay", "nothing_wrong"), "calm"), (("okay", "need_rest"), "tired"),
    (("okay", "bugging", "loss"), "sad"), (("unsure", "going_well", "fun"), "happy"),
])
@pytest.mark.parametrize("energy", ["high", "moderate", "low", "unsure"])
def test_the_line_they_pick_decides_the_mood(client, lines, mood, energy):
    data = analyze(client, answers(lines[0], energy, *lines[1:]))
    assert data["emotion"] == mood
    assert data["also_possible"] is None
    assert data["analysis_details"]["confidence_level"] == "high"


def test_mixed_offers_both_moods(client):
    for energy in ("high", "moderate", "low", "unsure"):
        data = analyze(client, answers("mixed", energy, "proud", "exhausted"))
        assert {data["emotion"], data["also_possible"]} == {"happy", "tired"}


def test_not_sure_about_everything_is_a_first_guess(client):
    data = analyze(client, {"overall": "unsure", "energy_level": "unsure", "topic": "unsure", "okay_thought": "unsure"})
    assert data["analysis_details"]["confidence_level"] == "low"
    assert data["indicators"] == []
    assert data["closest_words"] == []


def test_what_it_is_about_moves_the_words_not_the_mood(client):
    family = analyze(client, answers("bad", "low", "loss", topic="family"))
    people = analyze(client, answers("bad", "low", "loss", topic="people"))
    assert family["emotion"] == people["emotion"] == "sad"
    assert family["closest_words"][0] == "homesick"
    assert people["closest_words"][0] == "lonely"


def test_every_line_leads_to_words_of_its_own_mood():
    moods = {value: max(points, key=points.get) for q in THOUGHTS for value, points in ANSWER_POINTS[q].items()}
    for line, by_topic in ANSWER_WORDS.items():
        for words in by_topic.values():
            assert set(words) <= {w["word"] for w in EMOTION_WORDS[moods[line]]}, line


# --- what it's about ---

def test_the_topic_is_saved_once_and_only_when_named(client):
    check_in = analyze(client, answers("bad", "low", "loss", topic="family"))["check_in"]
    assert check_in["topic"] == "Family"
    assert check_in["user_responses"] == {"overall": "bad", "energy_level": "low", "bad_thought": "loss"}
    for topic in ("other", "nothing", "unsure"):
        assert "topic" not in analyze(client, answers("bad", "low", "loss", topic=topic))["check_in"]


# --- writing prompts ---

@pytest.mark.parametrize("initial,questions", [
    (answers("bad", "high", "go_wrong", topic="classes"), ["What happened with your classes?", "What are you worried will happen?"]),
    (answers("bad", "low", "loss", topic="career"), ["What happened with your career plans?", "What do you wish was different?"]),
    (answers("mixed", "high", "proud", "loss", topic="nothing"), ["What happened?", "What do you wish was different?"]),
    (answers("okay", "low", "need_rest"), ["What happened?", "What’s been taking your energy?"]),
    (answers("good", "high", "relaxed"), ["What happened?", "What was the best part?"]),
    ({"overall": "bad", "bad_thought": "unsure"}, ["What happened?", "How did that leave you feeling?"]),
])
def test_writing_prompts_follow_the_topic_and_the_line(client, initial, questions):
    data = client.post("/api/journaling-prompts", json={"responses": initial}).get_json()
    assert [p["question"] for p in data["journaling_prompts"]] == questions


def test_no_input_does_not_invent_a_feeling(client):
    data = analyze(client, {})
    assert data["emotion"] == "neutral"
    assert data["indicators"] == []
    assert data["analysis_details"]["confidence_level"] == "low"


# --- writing ---

@pytest.mark.parametrize("text,mood", [
    ("I'm worried about my exam", "anxious"),
    ("I can’t stop thinking about it", "anxious"),
    ("I can't stop crying", "sad"),
    ("I just want to cry", "sad"),
    ("my grandma died last week", "sad"),
    ("not just tired, completely drained", "tired"),
    ("I'm fed up with my roommate", "frustrated"),
    ("so much is piling up", "overwhelmed"),
])
def test_finds_feelings_the_student_has_now(text, mood):
    assert mood in find_feelings(text)


@pytest.mark.parametrize("text", [
    "I'm not worried or stressed",
    "not at all anxious",
    "I want to feel calm and relaxed",
    "it would help me calm down",
    "I was so anxious last week",
    "my roommate is really sad",
    "I made it through the download of my slides",
    "my phone died",
    "the course content is long",
])
def test_ignores_negated_wished_past_and_unrelated_words(text):
    assert find_feelings(text) == {}


def test_writing_can_change_the_result_and_is_quoted_back(client):
    initial = answers("bad", "moderate", "too_much")
    before = analyze(client, initial)["emotion"]
    data = analyze(client, initial, "I feel so lonely, I ate by myself again, I just want to cry")
    assert before != "sad"
    assert data["emotion"] == "sad"
    assert "you wrote “lonely”" in data["indicators"]
    # Quotes go back to the student, never into the stored record.
    assert "lonely" not in str(data["check_in"])


def test_what_they_wish_to_feel_is_not_what_they_feel(client):
    initial = answers("bad", "low", "loss")
    data = analyze(client, initial, "to be happy, excited and proud again", prompt="wish")
    assert data["emotion"] == "sad" and data["also_possible"] is None
    assert analyze(client, initial, "I wish I could kill myself", prompt="wish")["crisis_detected"]


# --- face and voice are clues, not judges ---

@pytest.mark.parametrize("cue", ["smile", "brows_raised", "brows_lowered"])
def test_face_cannot_overrule_clear_answers(client, cue):
    initial = answers("bad", "high", "unfair")
    assert analyze(client, initial, face_signals={cue: 1.0})["emotion"] == "frustrated"


# --- crisis check ---

@pytest.mark.parametrize("text", [
    "I don’t want to live anymore", "I dont want to be alive", "I wanna die", "I want to kms",
    "everyone would be better off if I was gone", "there's no point in living",
    "I don't want to wake up tomorrow", "I took a bunch of pills", "I've been cutting again",
    "I keep thinking about jumping off the parking garage", "I've been giving away my stuff",
])
def test_crisis_language_is_caught(text):
    assert detect_crisis_language([text])


@pytest.mark.parametrize("text", [
    "This exam is literally killing me", "I'm dead tired", "I died laughing at dinner",
    "I can't go on the trip because of work", "I need to end things with my boyfriend",
    "I took all the notes", "My parents would kill me if they saw my grades",
])
def test_everyday_exaggeration_is_not_flagged(text):
    assert not detect_crisis_language([text])


# --- patterns ---

def record(day, mood, hour=10, feedback=None):
    return {"timestamp": f"2026-12-{day:02d}T{hour:02d}:00:00", "emotion": mood,
            "user_responses": answers("bad", "low", "loss"),
            "actions_feedback": feedback or {}}


def patterns(client, check_ins, days=30):
    return client.post("/api/patterns", json={
        "check_ins": check_ins, "days": days, "client_time": "2026-12-20T22:00:00",
    }).get_json()


def test_no_pattern_is_claimed_from_two_check_ins(client):
    assert patterns(client, [record(18, "sad"), record(19, "sad")])["insights"] == []


def test_insights_only_use_the_chosen_period(client):
    old = [record(d, "sad") for d in range(1, 9)]
    recent = [record(d, "happy") for d in (17, 18, 19)] + [record(20, "calm")]
    texts = [i["text"] for i in patterns(client, old + recent, days=7)["insights"]]
    assert texts == ["You felt happy in 3 of 4 check-ins"]


def test_seven_days_means_seven_days(client):
    check_ins = [record(d, "sad") for d in range(10, 21)]
    assert patterns(client, check_ins, days=7)["total_check_ins"] == 7


def test_time_of_day_pattern_needs_a_real_difference(client):
    nights = [record(d, "anxious", hour) for d, hour in ((14, 21), (15, 23), (16, 22))]
    mornings = [record(d, "calm", 9) for d in (17, 18, 19)]
    found = [i["text"] for i in patterns(client, nights + mornings)["insights"] if i["type"] == "time_pattern"]
    assert "You felt anxious in 3 of 3 check-ins at night, and 0 of 3 at other times" in found
    always = [record(d, "anxious", h) for d, h in ((14, 21), (15, 23), (16, 22), (17, 9), (18, 9), (19, 9))]
    assert not [i for i in patterns(client, always)["insights"] if i["type"] == "time_pattern"]


def test_ideas_come_from_what_helped_this_student(client):
    data = patterns(client, [
        record(18, "anxious", feedback={"Take a 10-minute walk": 1, "3 Deep Breaths": 0}),
        record(19, "anxious", feedback={"Take a 10-minute walk": 1}),
    ])
    assert len(data["recommendations"]) == 1
    assert "Take a 10-minute walk" in data["recommendations"][0]
    assert "anxious" in data["recommendations"][0]


def test_a_hard_stretch_points_to_people_not_one_bad_day(client):
    one_day = [record(19, "sad", hour) for hour in (9, 12, 15, 18)]
    assert patterns(client, one_day)["recommendations"] == []
    stretch = [record(d, "sad") for d in (15, 16, 17, 18)]
    assert "counseling" in patterns(client, stretch)["recommendations"][0]


def test_no_filler_when_nothing_is_known(client):
    assert patterns(client, [record(19, "calm")])["recommendations"] == []


# --- actions follow the word the student picks ---

def test_each_mood_carries_its_own_actions(client):
    moods = client.get("/api/emotion-words").get_json()["moods"]
    for mood in moods:
        assert mood["immediate_actions"][0]["instructions"]
        assert mood["short_term_actions"]
        assert all(word["step"]["text"] and word["step"]["source"]["url"] for word in mood["words"])
