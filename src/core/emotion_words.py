"""
Emotion-word ladder for MoodLens.

Each broad mood has more precise words with a one-line hint and an everyday
example, so a student can move from "sad" to the word that actually fits
("lonely", "discouraged"...). Naming a feeling precisely is the core
emotional-intelligence skill MoodLens practices.
"""

from typing import Dict, List

EMOTION_WORDS: Dict[str, List[Dict[str, str]]] = {
    "anxious": [
        {"word": "nervous", "hint": "uneasy about something coming up",
         "example": "You're in the hallway, next up for an interview."},
        {"word": "worried", "hint": "your mind keeps returning to what could go wrong",
         "example": "Your mom's test results come back this week and you keep checking your phone."},
        {"word": "insecure", "hint": "doubting yourself or your place",
         "example": "Everyone in your seminar sounds smarter than you feel."},
        {"word": "restless", "hint": "can't settle or sit still",
         "example": "You've sat down to study four times and got up again each time."},
        {"word": "scared", "hint": "feeling unsafe or under threat",
         "example": "A storm siren goes off while you're alone in your apartment."},
        {"word": "on edge", "hint": "tense and easily startled",
         "example": "Too much coffee the morning of a test."},
    ],
    "sad": [
        {"word": "lonely", "hint": "wanting connection you don't have right now",
         "example": "Everyone seems to have found their group but you."},
        {"word": "disappointed", "hint": "something didn't go the way you hoped",
         "example": "You got a B after expecting an A."},
        {"word": "hurt", "hint": "someone's words or actions stung",
         "example": "A friend made a joke about you, and it stung."},
        {"word": "discouraged", "hint": "losing hope that effort will pay off",
         "example": "You studied hard, still got a C, and wonder if trying again is worth it."},
        {"word": "homesick", "hint": "missing people or places you love",
         "example": "Your friends back home post from your old hangout, and you wish you were there."},
        {"word": "grieving", "hint": "mourning a loss",
         "example": "Your grandmother died this fall, and you still go to call her."},
    ],
    "frustrated": [
        {"word": "irritated", "hint": "small things are getting to you",
         "example": "Someone near you in the library is chewing loudly."},
        {"word": "resentful", "hint": "feeling treated unfairly",
         "example": "You always clean and your roommate never does."},
        {"word": "impatient", "hint": "things are moving too slowly",
         "example": "Grades were due Monday, and you've refreshed the page all day."},
        {"word": "angry", "hint": "a strong sense that something is wrong",
         "example": "A group-project partner took credit for your work."},
        {"word": "jealous", "hint": "afraid of losing someone's attention to another person",
         "example": "Your best friend has a new best friend."},
        {"word": "powerless", "hint": "stuck in something you can't change",
         "example": "Your parents are fighting back home and you can't fix it from campus."},
    ],
    "overwhelmed": [
        {"word": "swamped", "hint": "too many tasks, not enough time",
         "example": "Two papers, a lab report and a shift, all before Friday."},
        {"word": "scattered", "hint": "attention pulled in every direction",
         "example": "You have six tabs open, a group chat buzzing, and half an email written."},
        {"word": "pressured", "hint": "feeling others' expectations weighing on you",
         "example": "Your parents keep asking about your GPA."},
        {"word": "stuck", "hint": "don't know where to start",
         "example": "The essay is open, and you've rewritten the first line for an hour."},
        {"word": "behind", "hint": "feeling like you can't catch up",
         "example": "You missed a week with the flu, and every class kept going."},
        {"word": "paralyzed", "hint": "so much that you freeze",
         "example": "Everything is due tomorrow, and you're lying on your bed scrolling."},
    ],
    "calm": [
        {"word": "relaxed", "hint": "body and mind at ease",
         "example": "You're stretched out on the quad with nowhere to be."},
        {"word": "content", "hint": "satisfied with how things are",
         "example": "A lazy Sunday watching a show with your roommate."},
        {"word": "settled", "hint": "things feel in place",
         "example": "Your room is set up, and you finally know your way around campus."},
        {"word": "grounded", "hint": "steady and present",
         "example": "Exam week is busy, but you've slept, eaten, and know your plan."},
        {"word": "relieved", "hint": "a weight has lifted",
         "example": "The exam you were dreading got moved to next week."},
        {"word": "peaceful", "hint": "quiet inside",
         "example": "You're up before everyone else, and snow is falling outside."},
    ],
    "happy": [
        {"word": "excited", "hint": "looking forward to something",
         "example": "Spring break trip is next week."},
        {"word": "grateful", "hint": "thankful for something or someone",
         "example": "A friend brought you soup when you were sick."},
        {"word": "proud", "hint": "you did something that matters to you",
         "example": "You pulled your grade up from a D to a B."},
        {"word": "hopeful", "hint": "expecting things to get better",
         "example": "The new tutor helped, and the next test looks doable."},
        {"word": "connected", "hint": "close to the people around you",
         "example": "You and your friends talked in the kitchen until 2 a.m."},
        {"word": "playful", "hint": "light and up for fun",
         "example": "A study break turns into a hallway sock-sliding contest."},
    ],
    "neutral": [
        {"word": "numb", "hint": "feelings seem switched off",
         "example": "Big news comes in, and you notice you don't feel much of anything."},
        {"word": "bored", "hint": "nothing is holding your interest",
         "example": "It's the third hour of a lecture you already understand."},
        {"word": "indifferent", "hint": "you don't much care either way",
         "example": "Your friends are debating where to eat, and any place is fine."},
        {"word": "disconnected", "hint": "distant from yourself or others",
         "example": "You're at dinner with friends, but it's like watching from far away."},
        {"word": "unsure", "hint": "can't tell what you feel yet",
         "example": "Someone asks how you are, and you honestly don't know."},
        {"word": "okay", "hint": "genuinely fine, nothing big going on",
         "example": "It's a regular Tuesday: class, lunch, laundry."},
    ],
    "tired": [
        {"word": "drained", "hint": "emotionally used up",
         "example": "You've been the one everyone vents to all week."},
        {"word": "sleepy", "hint": "your body needs sleep",
         "example": "You were up until 3 and your eyes keep closing in class."},
        {"word": "burnt out", "hint": "worn down by too much for too long",
         "example": "You used to love your major, and now opening the laptop feels impossible."},
        {"word": "unmotivated", "hint": "hard to care about starting",
         "example": "The assignment is easy, and you still can't make yourself open it."},
        {"word": "sluggish", "hint": "slow and heavy",
         "example": "You slept ten hours and still feel like you're moving through mud."},
        {"word": "worn out", "hint": "tired from a long stretch of effort",
         "example": "Finals just ended, and all you can do is lie on the couch."},
    ],
}

MOOD_LABELS = {
    "anxious": "Anxious", "sad": "Sad", "frustrated": "Frustrated", "overwhelmed": "Overwhelmed",
    "calm": "Calm", "happy": "Happy", "neutral": "Flat", "tired": "Tired",
}

# Each mood has its own colour. Close moods sit near each other, following the Mood
# Meter (energy x pleasantness): reds and pinks are tense, blues are low.
MOOD_COLOUR = {
    "anxious": "pink", "frustrated": "red", "overwhelmed": "plum", "happy": "yellow",
    "sad": "blue", "tired": "sky", "calm": "green", "neutral": "grey",
}
