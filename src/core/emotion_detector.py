"""
Simplified Emotion Detector for MoodLens
Combines guided questions, face analysis, and voice tone into unified emotion detection
"""

from typing import Dict, List, Optional

from src.core.mood_scoring import (
    ANSWER_POINTS,
    MOODS,
    POINTS_PER_PHRASE,
    find_feelings,
    score_answers,
    score_feelings,
)
from src.core.emotion_words import EMOTION_WORDS
from src.text_model import rank_words, read_moods

# The third prompt for every mood looks ahead ("Who or what could make the next
# hour easier?"), so "calm" in the answer isn't how they feel now. It still gets
# the crisis check.
PROMPTS_NOT_ABOUT_NOW = {f'{mood}_3' for mood in MOODS}

# With a lead this small, the second mood is offered as well.
CLOSE_CALL_POINTS = 1

ANSWER_REASONS = {
    ('energy_level', 'high'): 'your energy is high',
    ('energy_level', 'low'): 'your energy is low',
    ('thoughts', 'racing'): 'your mind keeps jumping around',
    ('thoughts', 'flowing'): 'your mind feels clear',
    ('thoughts', 'stuck'): 'your mind feels stuck',
    ('thoughts', 'foggy'): 'your mind feels slow or foggy',
    ('physical', 'tense'): 'your body feels tense',
    ('physical', 'heavy'): 'your body feels heavy',
    ('physical', 'relaxed'): 'your body feels comfortable',
    ('feeling_like', 'crying'): 'you feel like crying or being comforted',
    ('feeling_like', 'screaming'): 'you feel like snapping or shouting',
    ('feeling_like', 'laughing'): 'you feel like laughing or sharing good news',
    ('feeling_like', 'staying'): 'you want to stay right where you are',
    ('feeling_like', 'hiding'): 'you feel like avoiding it all',
    ('feeling_like', 'resting'): 'you feel like lying down',
    ('feeling_like', 'nothing'): 'you don’t feel like doing anything in particular',
}

class UnifiedEmotionDetector:
    def __init__(self):
        print("🧠 Initializing Unified Emotion Detector...")
        
        # Simplified emotion categories
        self.emotions = {
            'anxious': {
                'name': 'Anxious/Worried',
                'emoji': '😰',
                'description': 'Racing thoughts, tension, worry',
                'indicators': ['racing_thoughts', 'tension', 'worry', 'high_energy']
            },
            'sad': {
                'name': 'Sad/Down', 
                'emoji': '😢',
                'description': 'Low energy, withdrawn, tearful',
                'indicators': ['low_energy', 'withdrawn', 'tearful', 'crying']
            },
            'frustrated': {
                'name': 'Frustrated/Angry',
                'emoji': '😤', 
                'description': 'Tense, irritable, ready to explode',
                'indicators': ['tense', 'irritable', 'screaming', 'action_needed']
            },
            'overwhelmed': {
                'name': 'Overwhelmed',
                'emoji': '😫',
                'description': 'Too much, stuck, can\'t cope',
                'indicators': ['stuck_thoughts', 'too_much', 'cant_cope', 'racing_thoughts']
            },
            'calm': {
                'name': 'Calm/Peaceful',
                'emoji': '😌',
                'description': 'Relaxed, balanced, content',
                'indicators': ['relaxed', 'flowing_thoughts', 'neutral', 'balanced']
            },
            'happy': {
                'name': 'Happy/Energized',
                'emoji': '😊',
                'description': 'High energy, positive, excited',
                'indicators': ['high_energy', 'laughing', 'positive', 'better_mood']
            },
            'neutral': {
                'name': 'Neutral/Flat',
                'emoji': '😐',
                'description': 'Numb, disconnected, empty',
                'indicators': ['numb', 'nothing_feeling', 'same_mood', 'disconnected']
            },
            'tired': {
                'name': 'Tired/Drained',
                'emoji': '😴',
                'description': 'Exhausted, depleted, need rest',
                'indicators': ['low_energy', 'rest_needed', 'exhausted', 'drained']
            }
        }
        
        print("✅ Unified Emotion Detector ready!")
    
    def detect_emotion(self, initial_responses: Dict, journaling_responses: Dict, face_data: Optional[Dict] = None, voice_data: Optional[Dict] = None) -> Dict:
        """
        Suggest a mood from what the student said.

        Answers and writing decide the mood. Face and voice are clues, so they
        add at most one point each: enough to settle a near tie, never enough
        to overrule what the student told us.
        
        Args:
            initial_responses: Dict of initial categorization answers
            journaling_responses: Dict of journaling responses
            face_data: Optional face analysis results
            voice_data: Optional voice analysis results
            
        Returns:
            Dict with emotion, confidence, indicators, and actions
        """
        answers = [
            text for prompt_id, text in journaling_responses.items()
            if prompt_id not in PROMPTS_NOT_ABOUT_NOW
        ]
        feelings = find_feelings(" \n ".join(answers))
        # Feelings the student named come first. The model reads the writing
        # only when they named none. Its first guess counts as much as one named
        # feeling, and a close second counts a little less.
        read_between_lines = [] if feelings else read_moods(answers)
        answer_scores = score_answers(initial_responses)
        writing_scores = score_feelings(feelings)
        for place, mood in enumerate(read_between_lines):
            writing_scores[mood] = POINTS_PER_PHRASE - place
        face_scores = self._score_signal(face_data)
        voice_scores = self._score_signal(voice_data)
        final_scores = {
            mood: answer_scores[mood] + writing_scores[mood] + face_scores[mood] + voice_scores[mood]
            for mood in MOODS
        }

        ranked = sorted(final_scores.items(), key=lambda item: item[1], reverse=True)
        (emotion, top), (runner_up, second) = ranked[:2]
        if top == 0:
            emotion = 'neutral'
        lead = top - second
        close = top > 0 and lead <= CLOSE_CALL_POINTS

        actions = self.get_actions_for_emotion(emotion)
        return {
            'emotion': emotion,
            'emotion_name': self.emotions[emotion]['name'],
            'emotion_emoji': self.emotions[emotion]['emoji'],
            'confidence': lead / (lead + 3),
            'also_possible': runner_up if close else None,
            'description': self.emotions[emotion]['description'],
            'indicators': (
                (['what you wrote about often goes with this feeling'] if emotion in read_between_lines else [])
                + self._get_indicators(initial_responses, feelings, emotion)
            )[:4],
            'closest_words': rank_words(answers, [w['word'] for words in EMOTION_WORDS.values() for w in words]),
            'answer_indicators': self._get_indicators(initial_responses, {}, emotion),
            'immediate_actions': actions['immediate'],
            'short_term_actions': actions['short_term'],
            'all_scores': final_scores,
            'analysis_details': {
                'initial_scores': answer_scores,
                'journaling_scores': writing_scores,
                'face_scores': face_scores,
                'voice_scores': voice_scores
            }
        }

    @staticmethod
    def _score_signal(data: Optional[Dict]) -> Dict[str, float]:
        """Scale face or voice mood scores so the strongest one is worth one point."""
        clusters = data['cluster_scores'] if data else {}
        strongest = max(clusters.values(), default=0) or 1
        return {mood: clusters.get(mood, 0) / strongest for mood in MOODS}

    @staticmethod
    def _get_indicators(initial_responses: Dict, feelings: Dict[str, List[str]], emotion: str) -> List[str]:
        """The student's own words and answers that pointed to this mood."""
        indicators = [f'you wrote “{phrase}”' for phrase in feelings.get(emotion, [])[:2]]
        for question, answer in initial_responses.items():
            points = ANSWER_POINTS.get(question, {}).get(answer, {}).get(emotion, 0)
            if points >= 2:
                indicators.append(ANSWER_REASONS[(question, answer)])
        return indicators[:4]
    
    def get_actions_for_emotion(self, emotion: str) -> Dict[str, List[Dict]]:
        """Get immediate and short-term actions for the detected emotion"""
        actions = {
            'anxious': {
                'immediate': [
                    {'action': '3 Deep Breaths', 'type': 'breathing', 'duration': '2 min'},
                    {'action': '5-4-3-2-1 Grounding', 'type': 'grounding', 'duration': '3 min'},
                    {'action': 'Quick Body Scan', 'type': 'mindfulness', 'duration': '2 min'}
                ],
                'short_term': [
                    {'action': 'Take a 10-minute walk', 'type': 'movement', 'duration': '10 min'},
                    {'action': 'Write down your worries', 'type': 'journaling', 'duration': '15 min'},
                    {'action': 'Text a supportive friend', 'type': 'social', 'duration': '5 min'}
                ]
            },
            'sad': {
                'immediate': [
                    {'action': 'Gentle Self-Hug', 'type': 'self-care', 'duration': '1 min'},
                    {'action': 'Listen to Comforting Music', 'type': 'audio', 'duration': '5 min'},
                    {'action': 'Look at Happy Photos', 'type': 'visual', 'duration': '3 min'}
                ],
                'short_term': [
                    {'action': 'Take a warm shower', 'type': 'self-care', 'duration': '15 min'},
                    {'action': 'Call someone you love', 'type': 'social', 'duration': '20 min'},
                    {'action': 'Do something creative', 'type': 'expression', 'duration': '30 min'}
                ]
            },
            'frustrated': {
                'immediate': [
                    {'action': 'Take 5 Deep Breaths', 'type': 'breathing', 'duration': '2 min'},
                    {'action': 'Write Frustrations Down', 'type': 'journaling', 'duration': '3 min'},
                    {'action': '10 Jumping Jacks', 'type': 'movement', 'duration': '1 min'}
                ],
                'short_term': [
                    {'action': 'Go for a run or workout', 'type': 'movement', 'duration': '30 min'},
                    {'action': 'Talk to someone about it', 'type': 'social', 'duration': '20 min'},
                    {'action': 'Do something productive', 'type': 'action', 'duration': '45 min'}
                ]
            },
            'overwhelmed': {
                'immediate': [
                    {'action': 'Brain Dump Everything', 'type': 'journaling', 'duration': '5 min'},
                    {'action': 'Pick Just ONE Thing', 'type': 'focus', 'duration': '2 min'},
                    {'action': 'Take 5 Deep Breaths', 'type': 'breathing', 'duration': '2 min'}
                ],
                'short_term': [
                    {'action': 'Make a simple to-do list', 'type': 'organization', 'duration': '10 min'},
                    {'action': 'Say no to one thing', 'type': 'boundaries', 'duration': '5 min'},
                    {'action': 'Ask for help', 'type': 'social', 'duration': '15 min'}
                ]
            },
            'calm': {
                'immediate': [
                    {'action': 'Savor This Moment', 'type': 'mindfulness', 'duration': '2 min'},
                    {'action': 'Gentle Stretching', 'type': 'movement', 'duration': '5 min'},
                    {'action': 'Gratitude Practice', 'type': 'mindfulness', 'duration': '3 min'}
                ],
                'short_term': [
                    {'action': 'Plan something you enjoy', 'type': 'planning', 'duration': '20 min'},
                    {'action': 'Have a meaningful conversation', 'type': 'social', 'duration': '30 min'},
                    {'action': 'Do something creative', 'type': 'expression', 'duration': '45 min'}
                ]
            },
            'happy': {
                'immediate': [
                    {'action': 'Share Your Joy', 'type': 'social', 'duration': '2 min'},
                    {'action': 'Dance or Move', 'type': 'movement', 'duration': '3 min'},
                    {'action': 'Write Down What\'s Good', 'type': 'journaling', 'duration': '3 min'}
                ],
                'short_term': [
                    {'action': 'Do something fun', 'type': 'enjoyment', 'duration': '30 min'},
                    {'action': 'Help someone else', 'type': 'service', 'duration': '20 min'},
                    {'action': 'Plan more good things', 'type': 'planning', 'duration': '15 min'}
                ]
            },
            'neutral': {
                'immediate': [
                    {'action': 'Check In With Body', 'type': 'mindfulness', 'duration': '2 min'},
                    {'action': 'Do Something Small', 'type': 'action', 'duration': '5 min'},
                    {'action': 'Connect With Someone', 'type': 'social', 'duration': '3 min'}
                ],
                'short_term': [
                    {'action': 'Try something new', 'type': 'exploration', 'duration': '30 min'},
                    {'action': 'Reflect on your needs', 'type': 'journaling', 'duration': '20 min'},
                    {'action': 'Do something meaningful', 'type': 'purpose', 'duration': '45 min'}
                ]
            },
            'tired': {
                'immediate': [
                    {'action': 'Rest Your Eyes', 'type': 'rest', 'duration': '3 min'},
                    {'action': 'Drink Water', 'type': 'self-care', 'duration': '1 min'},
                    {'action': 'Gentle Stretching', 'type': 'movement', 'duration': '2 min'}
                ],
                'short_term': [
                    {'action': 'Take a nap', 'type': 'rest', 'duration': '20 min'},
                    {'action': 'Go to bed early', 'type': 'rest', 'duration': '8 hours'},
                    {'action': 'Reduce commitments', 'type': 'boundaries', 'duration': '10 min'}
                ]
            }
        }
        
        return actions.get(emotion, {
            'immediate': [{'action': 'Take a deep breath', 'type': 'breathing', 'duration': '1 min'}],
            'short_term': [{'action': 'Check in with yourself', 'type': 'mindfulness', 'duration': '10 min'}]
        })

# Test the emotion detector
if __name__ == "__main__":
    detector = UnifiedEmotionDetector()
    
    # Test with sample responses
    test_initial_responses = {
        'energy_level': 'low',
        'thoughts': 'stuck', 
        'physical': 'tense',
        'feeling_like': 'crying'
    }
    
    test_journaling_responses = {
        'sad_1': 'I feel really down today, everything seems hopeless',
        'sad_2': 'My body feels heavy and I have no energy',
        'sad_3': 'I wish someone understood how empty I feel inside',
        'sad_4': 'Usually talking to friends helps but I feel too sad to reach out'
    }
    
    result = detector.detect_emotion(test_initial_responses, test_journaling_responses)
    print(f"Detected emotion: {result['emotion_emoji']} {result['emotion_name']}")
    print(f"Confidence: {result['confidence']:.1%}")
    print(f"Indicators: {', '.join(result['indicators'])}")
    print(f"Immediate actions: {[a['action'] for a in result['immediate_actions']]}")

