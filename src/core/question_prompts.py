"""
Question Prompts for MoodLens Guided Check-in
Initial categorization questions followed by directed journaling prompts
"""

from src.core.mood_scoring import score_answers


class QuestionPrompts:
    def __init__(self):
        # Initial categorization questions (MCQ to determine emotion category).
        # The page shows the text without its emoji. Saved check-ins hold the
        # values, so keep a value's meaning and add a new one instead.
        self.initial_questions = [
            {
                'id': 'energy_level',
                'question': 'How much energy do you have right now?',
                'options': [
                    {'value': 'high', 'text': '⚡ A lot', 'emoji': '⚡'},
                    {'value': 'moderate', 'text': '😌 Some', 'emoji': '😌'},
                    {'value': 'low', 'text': '😴 Hardly any', 'emoji': '😴'}
                ],
                'category': 'physical'
            },
            {
                'id': 'thoughts',
                'question': 'What is your mind doing?',
                'options': [
                    {'value': 'racing', 'text': '🌪️ Jumping from one thing to the next', 'emoji': '🌪️'},
                    {'value': 'flowing', 'text': '🌊 Clear and easy', 'emoji': '🌊'},
                    {'value': 'stuck', 'text': '🧊 Stuck, can’t get going', 'emoji': '🧊'},
                    {'value': 'foggy', 'text': '🌫️ Slow or foggy', 'emoji': '🌫️'}
                ],
                'category': 'mental'
            },
            {
                'id': 'physical',
                'question': 'How does your body feel?',
                'options': [
                    {'value': 'tense', 'text': '😰 Tense or restless', 'emoji': '😰'},
                    {'value': 'heavy', 'text': '🪨 Heavy', 'emoji': '🪨'},
                    {'value': 'relaxed', 'text': '😌 Loose and comfortable', 'emoji': '😌'},
                    {'value': 'neutral', 'text': '😐 Nothing special', 'emoji': '😐'}
                ],
                'category': 'physical'
            },
            {
                'id': 'feeling_like',
                'question': 'What do you feel like doing?',
                'options': [
                    {'value': 'laughing', 'text': '😊 Laughing or sharing good news', 'emoji': '😊'},
                    {'value': 'staying', 'text': '🌿 Staying right where I am', 'emoji': '🌿'},
                    {'value': 'crying', 'text': '😢 Crying or being comforted', 'emoji': '😢'},
                    {'value': 'screaming', 'text': '😤 Snapping at someone or shouting', 'emoji': '😤'},
                    {'value': 'hiding', 'text': '🙈 Avoiding it all', 'emoji': '🙈'},
                    {'value': 'resting', 'text': '🛏️ Lying down', 'emoji': '🛏️'},
                    {'value': 'nothing', 'text': '😶 Nothing in particular', 'emoji': '😶'}
                ],
                'category': 'emotional'
            }
        ]
        
        # Directed journaling prompts based on emotion category. The first two
        # ask what happened and what it means, without telling the student how
        # they feel. The third looks ahead, so it isn't read as a feeling now
        # (see PROMPTS_NOT_ABOUT_NOW in emotion_detector.py).
        self.journaling_prompts = {
            'anxious': [
                {
                    'id': 'anxious_1',
                    'question': 'What’s coming up, or still up in the air, that’s on your mind?',
                    'placeholder': 'Lab results on Thursday, a text with no reply...',
                    'category': 'triggers'
                },
                {
                    'id': 'anxious_2',
                    'question': 'What are you afraid might happen?',
                    'placeholder': 'The version your mind keeps replaying...',
                    'category': 'worries'
                },
                {
                    'id': 'anxious_3',
                    'question': 'What’s one part of this you can do something about?',
                    'placeholder': 'Even a small part counts...',
                    'category': 'action'
                }
            ],
            'sad': [
                {
                    'id': 'sad_1',
                    'question': 'What happened, today or lately, that’s weighing on you?',
                    'placeholder': 'A call from home, an empty weekend...',
                    'category': 'triggers'
                },
                {
                    'id': 'sad_2',
                    'question': 'What do you miss, or wish had gone differently?',
                    'placeholder': 'A person, a place, how something ended...',
                    'category': 'meaning'
                },
                {
                    'id': 'sad_3',
                    'question': 'Who or what could make the next hour a little easier?',
                    'placeholder': 'A person, a song, some fresh air...',
                    'category': 'needs'
                }
            ],
            'frustrated': [
                {
                    'id': 'frustrated_1',
                    'question': 'What happened, and who or what got in the way?',
                    'placeholder': 'My lab partner didn’t show up again...',
                    'category': 'triggers'
                },
                {
                    'id': 'frustrated_2',
                    'question': 'What felt unfair or out of your control about it?',
                    'placeholder': 'I did my part and still lost the points...',
                    'category': 'meaning'
                },
                {
                    'id': 'frustrated_3',
                    'question': 'What would you want to say or change, if you could?',
                    'placeholder': 'Nobody else will read this...',
                    'category': 'action'
                }
            ],
            'overwhelmed': [
                {
                    'id': 'overwhelmed_1',
                    'question': 'What’s on your plate right now? List as much as you like.',
                    'placeholder': 'Essay, shift tonight, laundry, call Mom...',
                    'category': 'triggers'
                },
                {
                    'id': 'overwhelmed_2',
                    'question': 'Which one is weighing on you the most, and why?',
                    'placeholder': 'The one you keep avoiding...',
                    'category': 'meaning'
                },
                {
                    'id': 'overwhelmed_3',
                    'question': 'What could wait, or be handed to someone else?',
                    'placeholder': 'Anything that isn’t due today...',
                    'category': 'action'
                }
            ],
            'calm': [
                {
                    'id': 'calm_1',
                    'question': 'What’s helped today feel steady?',
                    'placeholder': 'A slow morning, a finished assignment...',
                    'category': 'sources'
                },
                {
                    'id': 'calm_2',
                    'question': 'What’s different from a harder day?',
                    'placeholder': 'Sleep, people, a lighter schedule...',
                    'category': 'meaning'
                },
                {
                    'id': 'calm_3',
                    'question': 'What would you like to do with this time?',
                    'placeholder': 'Something you enjoy, or nothing at all...',
                    'category': 'intention'
                }
            ],
            'happy': [
                {
                    'id': 'happy_1',
                    'question': 'What happened that felt good?',
                    'placeholder': 'Good news, a great conversation...',
                    'category': 'sources'
                },
                {
                    'id': 'happy_2',
                    'question': 'What did it mean to you?',
                    'placeholder': 'Why this one mattered...',
                    'category': 'meaning'
                },
                {
                    'id': 'happy_3',
                    'question': 'Who would you like to tell?',
                    'placeholder': 'Someone who would be glad to hear it...',
                    'category': 'connection'
                }
            ],
            'neutral': [
                {
                    'id': 'neutral_1',
                    'question': 'What did the last few hours look like?',
                    'placeholder': 'Class, lunch, back to my room...',
                    'category': 'context'
                },
                {
                    'id': 'neutral_2',
                    'question': 'If something was sitting underneath “fine”, what might it be?',
                    'placeholder': 'It’s okay if there’s nothing there...',
                    'category': 'meaning'
                },
                {
                    'id': 'neutral_3',
                    'question': 'What’s one thing you’d like from the rest of today?',
                    'placeholder': 'Something small is enough...',
                    'category': 'intention'
                }
            ],
            'tired': [
                {
                    'id': 'tired_1',
                    'question': 'What have the last few days looked like, sleep included?',
                    'placeholder': 'Up until 3, class at 9, then work...',
                    'category': 'sources'
                },
                {
                    'id': 'tired_2',
                    'question': 'Is it more your body that’s tired, or are you worn down by something?',
                    'placeholder': 'Legs are fine, but I’m done with people...',
                    'category': 'meaning'
                },
                {
                    'id': 'tired_3',
                    'question': 'What’s one thing you could skip, move or say no to?',
                    'placeholder': 'A meeting, a favor, one more episode...',
                    'category': 'action'
                }
            ]
        }
        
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
    
    def get_journaling_prompts(self, emotion_category: str) -> list:
        """Get journaling prompts for a specific emotion category"""
        return self.journaling_prompts.get(emotion_category, [])
    
    def get_voice_prompts(self) -> list:
        """Get voice analysis prompts"""
        return self.voice_prompts
    
    def determine_emotion_category(self, initial_responses: dict) -> str:
        """Pick the journaling prompts with the same answer scores as the result"""
        scores = score_answers(initial_responses)
        if not any(scores.values()):
            return 'neutral'
        return max(scores, key=scores.get)
    
    def validate_initial_response(self, question_id: str, response: str) -> bool:
        """Validate if a response is valid for an initial question"""
        question = next((q for q in self.initial_questions if q['id'] == question_id), None)
        if not question:
            return False
        
        valid_values = [option['value'] for option in question['options']]
        return response in valid_values
    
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
    
    print("Initial Categorization Questions:")
    for i, question in enumerate(prompts.get_initial_questions()):
        print(f"{i+1}. {question['question']}")
        for option in question['options']:
            print(f"   {option['text']}")
        print()
    
    # Test emotion category determination
    test_responses = {
        'energy_level': 'low',
        'thoughts': 'stuck',
        'physical': 'tense',
        'feeling_like': 'crying'
    }
    
    category = prompts.determine_emotion_category(test_responses)
    print(f"Test responses lead to category: {category}")
    
    # Show journaling prompts for that category
    journaling = prompts.get_journaling_prompts(category)
    print(f"\nJournaling prompts for {category}:")
    for i, prompt in enumerate(journaling):
        print(f"{i+1}. {prompt['question']}")
        print(f"   Placeholder: {prompt['placeholder']}")
        print()
    
    # Show voice prompts
    voice_prompts = prompts.get_voice_prompts()
    print("Voice Analysis Prompts:")
    for i, prompt in enumerate(voice_prompts):
        print(f"{i+1}. \"{prompt['text']}\"")
        print(f"   Instruction: {prompt['instruction']}")
        print(f"   Focus: {prompt['analysis_focus']}")
        print()

