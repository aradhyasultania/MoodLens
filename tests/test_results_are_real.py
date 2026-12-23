"""Results must follow what the student said: their answers, their words, their history."""

import itertools

import pytest

from moodlens_simplified import app
from src.core.mood_scoring import ANSWER_POINTS, MOODS, find_feelings
from src.core.question_prompts import QuestionPrompts
from src.core.safety import detect_crisis_language


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client


def answers(energy, thoughts, body, like):
    return {"energy_level": energy, "thoughts": thoughts, "physical": body, "feeling_like": like}


ALL_ANSWERS = [
    dict(zip(ANSWER_POINTS, combo))
    for combo in itertools.product(*(options for options in ANSWER_POINTS.values()))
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


def test_journaling_prompts_match_the_mood_the_answers_give(client):
    for initial in ALL_ANSWERS:
        prompts = client.post("/api/journaling-prompts", json={"responses": initial}).get_json()
        assert prompts["emotion_category"] == analyze(client, initial)["emotion"]


def test_the_page_and_the_scores_offer_the_same_answers():
    asked = {q["id"]: {o["value"] for o in q["options"]} for q in QuestionPrompts().get_initial_questions()}
    assert asked == {question: set(options) for question, options in ANSWER_POINTS.items()}


def test_answers_saved_before_the_new_questions_still_count():
    old = {"energy_level": {"high", "moderate", "low"}, "thoughts": {"racing", "flowing", "stuck"},
           "physical": {"tense", "neutral", "relaxed"}, "feeling_like": {"crying", "screaming", "laughing", "nothing"}}
    for question, values in old.items():
        assert values <= set(ANSWER_POINTS[question])


@pytest.mark.parametrize("initial,mood", [
    (("moderate", "racing", "tense", "hiding"), "anxious"),
    (("low", "foggy", "heavy", "resting"), "tired"),
    (("moderate", "flowing", "relaxed", "staying"), "calm"),
])
def test_new_answers_reach_moods_the_old_ones_missed(client, initial, mood):
    assert analyze(client, answers(*initial))["emotion"] == mood


def test_clear_answers_are_not_called_mixed(client):
    data = analyze(client, answers("high", "flowing", "relaxed", "laughing"))
    assert data["emotion"] == "happy"
    assert data["analysis_details"]["confidence_level"] == "high"
    assert data["also_possible"] is None


def test_near_tie_offers_both_moods(client):
    data = analyze(client, answers("moderate", "racing", "neutral", "hiding"))
    assert data["analysis_details"]["confidence_level"] == "low"
    assert {data["emotion"], data["also_possible"]} == {"anxious", "overwhelmed"}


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
    initial = answers("moderate", "stuck", "neutral", "nothing")
    before = analyze(client, initial)["emotion"]
    data = analyze(client, initial, "I feel so lonely, I ate by myself again")
    assert before != "sad"
    assert data["emotion"] == "sad"
    assert "you wrote “lonely”" in data["indicators"]
    # Quotes go back to the student, never into the stored record.
    assert "lonely" not in str(data["check_in"])


def test_what_they_wish_to_feel_is_not_what_they_feel(client):
    initial = answers("low", "stuck", "neutral", "nothing")
    assert analyze(client, initial, "happy and excited", prompt="neutral_3")["emotion"] != "happy"


# --- face and voice are clues, not judges ---

@pytest.mark.parametrize("cue", ["smile", "brows_raised", "brows_lowered"])
def test_face_cannot_overrule_clear_answers(client, cue):
    initial = answers("high", "racing", "tense", "screaming")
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
            "user_responses": answers("low", "racing", "tense", "crying"),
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
