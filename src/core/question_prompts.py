"""
Question Prompts for MoodLens Guided Check-in
Four opening questions, then two short writing prompts that follow from them
"""

from src.core.mood_scoring import score_answers

NOT_SURE = {'value': 'unsure', 'text': 'Not sure'}

# The lines to recognize yourself in, for question 4. Saved check-ins hold the
# values, so keep a value's meaning and add a new one instead.
THOUGHTS = {
    'good_thought': [
        {'value': 'looking_forward', 'text': 'I’m looking forward to something'},
        {'value': 'proud', 'text': 'I’m proud of something I did'},
        {'value': 'made_my_day', 'text': 'Someone made my day'},
        {'value': 'fun', 'text': 'I’m just having fun'},
        {'value': 'relaxed', 'text': 'I feel relaxed'},
        NOT_SURE,
    ],
    'okay_thought': [
        {'value': 'nothing_wrong', 'text': 'Nothing’s bothering me'},
        {'value': 'normal_day', 'text': 'It’s just a normal day'},
        {'value': 'need_rest', 'text': 'I could use some rest'},
        # `opens` shows a second list under this one, to say which.
        {'value': 'bugging', 'text': 'Something’s bugging me a little', 'opens': 'bad_thought'},
        {'value': 'going_well', 'text': 'Something good is going on', 'opens': 'good_thought', 'only_for': 'unsure'},
        NOT_SURE,
    ],
    'bad_thought': [
        {'value': 'go_wrong', 'text': 'Something might go wrong'},
        {'value': 'too_much', 'text': 'There’s too much to deal with'},
        {'value': 'unfair', 'text': 'This isn’t fair, or something’s in my way'},
        {'value': 'loss', 'text': 'I lost or miss something'},
        {'value': 'exhausted', 'text': 'I’m exhausted'},
        {'value': 'flat', 'text': 'I don’t feel much'},
        NOT_SURE,
    ],
}

# What a check-in was about, as Patterns shows it. The other two answers name no topic.
TOPICS = {
    'classes': 'Classes', 'career': 'Career', 'people': 'People', 'family': 'Family',
    'money': 'Money', 'health': 'Health', 'future': 'The future',
}

WHAT_HAPPENED = {
    'classes': 'What happened with your classes?',
    'career': 'What happened with your career plans?',
    'people': 'What happened with the people in your life?',
    'family': 'What happened with your family?',
    'money': 'What happened with money?',
    'health': 'What happened with your health?',
    'future': 'What happened that got you thinking about the future?',
}

# The second writing prompt, by the line picked in question 4: id, question, placeholder.
BEST_PART = ('best_part', 'What was the best part?', 'The moment you’d tell a friend about...')
TODAY = ('today', 'What did you do today?', 'Class, lunch, back to my room...')
ENERGY = ('energy', 'What’s been taking your energy?', 'Up until 3, class at 9, then work...')
SECOND_PROMPT = {
    'go_wrong': ('worried_about', 'What are you worried will happen?', 'The version your mind keeps replaying...'),
    'too_much': ('biggest', 'What’s the biggest thing on your list?', 'The one you keep avoiding...'),
    'unfair': ('bothered', 'What bothered you the most?', 'I did my part and still lost the points...'),
    'loss': ('wish', 'What do you wish was different?', 'A person, a place, how something ended...'),
    'exhausted': ENERGY, 'need_rest': ENERGY,
    'flat': TODAY, 'nothing_wrong': TODAY, 'normal_day': TODAY,
    **{option['value']: BEST_PART for option in THOUGHTS['good_thought'] if option is not NOT_SURE},
}
# For someone who wasn't sure which line fit, so it doesn't assume a feeling.
FEELING = ('feeling', 'How did that leave you feeling?', 'Any word is fine, even a vague one...')


def topic_label(initial_responses: dict):
    """What the check-in was about, or None if the student named no topic."""
    return TOPICS.get(initial_responses.get('topic'))


class QuestionPrompts:
    def __init__(self):
        self.initial_questions = [
            {
                'id': 'overall',
                'question': 'How are you feeling overall?',
                'options': [
                    {'value': 'good', 'text': 'Good'},
                    {'value': 'okay', 'text': 'Okay'},
                    {'value': 'bad', 'text': 'Bad'},
                    {'value': 'mixed', 'text': 'Mixed'},
                    NOT_SURE,
                ],
            },
            {
                'id': 'energy_level',
                'question': 'How much energy do you have?',
                'options': [
                    {'value': 'high', 'text': 'A lot'},
                    {'value': 'moderate', 'text': 'Some'},
                    {'value': 'low', 'text': 'Very little'},
                    NOT_SURE,
                ],
            },
            {
                'id': 'topic',
                'question': 'What’s been on your mind most?',
                # Asked differently after some answers to the first question.
                'question_after': {
                    'good': 'What’s making it good?',
                    'bad': 'What’s bothering you most?',
                    'mixed': 'What’s bothering you most?',
                },
                'options': [{'value': value, 'text': text} for value, text in TOPICS.items()]
                           + [{'value': 'other', 'text': 'Other'}, {'value': 'nothing', 'text': 'Nothing specific'}, NOT_SURE],
            },
            {
                'id': 'thought',
                'question': 'Which sounds most like you?',
                # Which lists to show after each answer to the first question.
                'lists_after': {
                    'good': ['good_thought'], 'okay': ['okay_thought'], 'bad': ['bad_thought'],
                    'mixed': ['good_thought', 'bad_thought'], 'unsure': ['okay_thought'],
                },
                'lists': THOUGHTS,
            },
        ]
        self.answer_options = {q['id']: q['options'] for q in self.initial_questions if 'options' in q}
        self.answer_options.update(THOUGHTS)

        # Voice analysis prompts - exact lines to say
        self.voice_prompts = [
            {
                'id': 'voice_1',
                'text': 'The quick brown fox jumps over the lazy dog.',
                'instruction': 'Please read this sentence naturally, as you would normally speak.',
                'analysis_focus': 'natural_speech_patterns'
            },
            {
                'id': 'voice_2', 
                'text': 'I am feeling okay today.',
                'instruction': 'Say this sentence as if you\'re telling a friend how you feel.',
                'analysis_focus': 'emotional_expression'
            },
            {
                'id': 'voice_3',
                'text': 'Everything will be alright.',
                'instruction': 'Say this sentence as if you\'re trying to reassure yourself.',
                'analysis_focus': 'self_reassurance'
            }
        ]
        
        # Welcome messages
        self.welcome_messages = [
            "Let's check in with how you're feeling right now",
            "Take a moment to connect with yourself",
            "How are you doing today?",
            "Let's explore what you're experiencing",
            "Time for a gentle emotional check-in"
        ]
        
        # Encouraging messages during the process
        self.encouragement_messages = [
            "Thank you for sharing that",
            "That's helpful to know",
            "I appreciate your honesty",
            "That makes sense",
            "Thank you for being open"
        ]
        
        # Analysis messages
        self.analysis_messages = [
            "Taking a moment to understand what you're experiencing...",
            "Reflecting on your responses...",
            "Processing your emotional state...",
            "Analyzing your feelings...",
            "Understanding your current state..."
        ]
    
    def get_initial_questions(self) -> list:
        """Get initial categorization questions"""
        return self.initial_questions
    
    def get_initial_question_count(self) -> int:
        """Get number of initial questions"""
        return len(self.initial_questions)
    
    def get_journaling_prompts(self, initial_responses: dict) -> list:
        """What happened, then one question that follows from the line they picked"""
        # A hard thought leads when they picked a good one too.
        picked = [initial_responses.get(q) for q in ('bad_thought', 'good_thought', 'okay_thought')]
        second = next((SECOND_PROMPT[value] for value in picked if value in SECOND_PROMPT), FEELING)
        what_happened = WHAT_HAPPENED.get(initial_responses.get('topic'), 'What happened?')
        return [
            {'id': prompt_id, 'question': question, 'placeholder': placeholder}
            for prompt_id, question, placeholder in (
                ('happened', what_happened, 'A sentence or two is plenty...'), second,
            )
        ]
    
    def get_voice_prompts(self) -> list:
        """Get voice analysis prompts"""
        return self.voice_prompts
    
    def determine_emotion_category(self, initial_responses: dict) -> str:
        """The mood the answers point to, scored the same way as the result"""
        scores = score_answers(initial_responses)
        if not any(scores.values()):
            return 'neutral'
        return max(scores, key=scores.get)
    
    def validate_initial_response(self, question_id: str, response: str) -> bool:
        """Validate if a response is valid for an initial question"""
        return response in [option['value'] for option in self.answer_options.get(question_id, [])]
    
    def get_random_welcome(self) -> str:
        """Get a random welcome message"""
        import random
        return random.choice(self.welcome_messages)
    
    def get_random_encouragement(self) -> str:
        """Get a random encouragement message"""
        import random
        return random.choice(self.encouragement_messages)
    
    def get_random_analysis_message(self) -> str:
        """Get a random analysis message"""
        import random
        return random.choice(self.analysis_messages)

# Test the question prompts
if __name__ == "__main__":
    prompts = QuestionPrompts()
    
    print("MoodLens Question Prompts - New Design")
    print("=" * 50)
    print(f"Initial questions: {prompts.get_initial_question_count()}")
    print(f"Welcome message: {prompts.get_random_welcome()}")
    print()
    
    test_responses = {'overall': 'bad', 'energy_level': 'low', 'topic': 'family', 'bad_thought': 'loss'}
    print(f"Test responses lead to category: {prompts.determine_emotion_category(test_responses)}")
    for prompt in prompts.get_journaling_prompts(test_responses):
        print(f"- {prompt['question']}")
    
    # Show voice prompts
    voice_prompts = prompts.get_voice_prompts()
    print("Voice Analysis Prompts:")
    for i, prompt in enumerate(voice_prompts):
        print(f"{i+1}. \"{prompt['text']}\"")
        print(f"   Instruction: {prompt['instruction']}")
        print(f"   Focus: {prompt['analysis_focus']}")
        print()

