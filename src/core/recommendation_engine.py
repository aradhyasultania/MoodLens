"""
Recommendation Engine for MoodLens
Provides action-focused guidance and immediate interventions
"""

import json
import os
from typing import Dict, List, Optional
from datetime import datetime


# Step-by-step guides for the remaining actions the detector recommends.
# (type, duration, steps)
EXTRA_ACTION_GUIDES = {
    'Ask for help': ('social', '15 min', [
        "Pick one specific thing you're stuck on",
        "Think of one person who could help (friend, TA, advisor, family)",
        "Send a short message: what you need and by when",
        "Remember: asking for help is a skill, not a weakness",
    ]),
    'Call someone you love': ('social', '20 min', [
        "Pick someone who usually leaves you feeling better",
        "Text first if calling out of the blue feels awkward",
        "You don't have to talk about your feelings, just connect",
        "Notice how you feel after hanging up",
    ]),
    'Check In With Body': ('mindfulness', '2 min', [
        "Sit still and close your eyes if that feels okay",
        "Notice your shoulders, jaw and stomach",
        "Ask: is anything tense, heavy or tired?",
        "Breathe toward any tight spot and let it soften a little",
    ]),
    'Connect With Someone': ('social', '3 min', [
        "Send a quick message to a friend, even just 'thinking of you'",
        "Or say hi to someone nearby",
        "Small moments of connection still count",
    ]),
    'Dance or Move': ('movement', '3 min', [
        "Put on one song you love",
        "Move however your body wants, nobody's watching",
        "Let the energy out for the whole song",
    ]),
    'Do Something Small': ('action', '5 min', [
        "Pick the smallest useful task you can see (make your bed, reply to one email)",
        "Do just that one thing",
        "Notice the small win before deciding what's next",
    ]),
    'Do something creative': ('expression', '45 min', [
        "Choose any medium: drawing, music, writing, cooking, photos",
        "Aim to make something, not something good",
        "Let your current feeling shape what you make",
    ]),
    'Do something fun': ('enjoyment', '30 min', [
        "Pick something you enjoy purely for fun",
        "Put your phone on do-not-disturb if you can",
        "Let yourself enjoy it without guilt",
    ]),
    'Do something meaningful': ('purpose', '45 min', [
        "Think of something that matters to you beyond grades or tasks",
        "Spend some time on it: a project, a person, a cause",
        "Notice how it feels to act on what you care about",
    ]),
    'Do something productive': ('action', '45 min', [
        "Use the good energy on a task you've been putting off",
        "Set a timer for 25 minutes and focus on it",
        "Take a 5-minute break, then decide whether to continue",
    ]),
    'Drink Water': ('self-care', '1 min', [
        "Get a full glass of water",
        "Drink it slowly",
        "Low energy and low mood are sometimes partly thirst",
    ]),
    'Gentle Stretching': ('movement', '2 min', [
        "Stand up and reach your arms overhead",
        "Slowly roll your neck and shoulders",
        "Bend forward gently and let your arms hang",
        "Breathe slowly through each stretch",
    ]),
    'Go for a run or workout': ('movement', '30 min', [
        "Pick something that gets your heart rate up",
        "Warm up for 5 minutes",
        "Put the frustration into the movement",
        "Cool down and notice how your body feels",
    ]),
    'Go to bed early': ('rest', '8 hours', [
        "Set a time to stop screens about 30 minutes before bed",
        "Dim the lights and do something calm",
        "Let tomorrow's tasks wait until tomorrow",
    ]),
    'Gratitude Practice': ('mindfulness', '3 min', [
        "Think of three things that went okay today, however small",
        "For each one, notice why it mattered",
        "Write them down if you want to remember them",
    ]),
    'Have a meaningful conversation': ('social', '30 min', [
        "Reach out to someone you trust",
        "Share something real about how you've been",
        "Ask them how they really are too",
    ]),
    'Help someone else': ('service', '20 min', [
        "Look for a small way to help: a friend, roommate or classmate",
        "Offer it without expecting anything back",
        "Notice how helping shifts your own mood",
    ]),
    'Make a simple to-do list': ('organization', '10 min', [
        "Write down everything on your mind",
        "Circle the 3 most important items",
        "Pick the very first small step for one of them",
        "Let the rest wait on the list",
    ]),
    'Plan more good things': ('planning', '15 min', [
        "Notice what made today good",
        "Schedule one more of it this week",
        "Put it in your calendar so it happens",
    ]),
    'Plan something you enjoy': ('planning', '20 min', [
        "Pick something small to look forward to this week",
        "Choose a time and put it in your calendar",
        "Invite someone if that would make it better",
    ]),
    'Reduce commitments': ('boundaries', '10 min', [
        "List what you've committed to this week",
        "Mark anything that can be dropped, delayed or shared",
        "Send one message to free up some time",
    ]),
    'Reflect on your needs': ('journaling', '20 min', [
        "Write: what do I need more of right now?",
        "Write: what do I need less of?",
        "Pick one small way to meet one need today",
    ]),
    'Rest Your Eyes': ('rest', '3 min', [
        "Look away from screens",
        "Close your eyes or look at something far away",
        "Breathe slowly for a few minutes",
    ]),
    'Savor This Moment': ('mindfulness', '2 min', [
        "Pause and notice what feels good right now",
        "Name it to yourself",
        "Stay with the feeling for a few breaths",
    ]),
    'Say no to one thing': ('boundaries', '5 min', [
        "Pick one request or plan that's draining you",
        "Decline it kindly and briefly",
        "You don't owe a long explanation",
    ]),
    'Share Your Joy': ('social', '2 min', [
        "Tell someone what's making you happy",
        "Send a message, call or tell someone nearby",
        "Sharing good moments tends to make them last longer",
    ]),
    'Take 5 Deep Breaths': ('breathing', '2 min', [
        "Sit or stand comfortably",
        "Breathe in through your nose for 4 counts",
        "Breathe out slowly through your mouth for 6 counts",
        "Repeat 5 times",
    ]),
    'Take a 10-minute walk': ('movement', '10 min', [
        "Step outside if you can",
        "Walk at an easy pace, no destination needed",
        "Notice what you see and hear around you",
    ]),
    'Take a nap': ('rest', '20 min', [
        "Set an alarm for 20 minutes so you don't wake up groggy",
        "Lie down somewhere quiet and dark",
        "It's okay if you only rest and don't fall asleep",
    ]),
    'Take a warm shower': ('self-care', '15 min', [
        "Make the water comfortably warm",
        "Focus on how the water feels",
        "Let the warmth loosen your shoulders",
    ]),
    'Talk to someone about it': ('social', '20 min', [
        "Choose someone you trust: a friend, family member or campus counselor",
        "Say what's been going on in a sentence or two",
        "You don't need a solution, just to be heard",
    ]),
    'Text a supportive friend': ('social', '5 min', [
        "Pick a friend who's easy to talk to",
        "Send something simple: 'having a rough day, can we chat?'",
        "Reaching out is a strong move, not a needy one",
    ]),
    'Try something new': ('exploration', '30 min', [
        "Pick something small you've never done: a new place, recipe or song",
        "Go in curious, not aiming to be good at it",
        "Notice what surprised you",
    ]),
    "Write Down What's Good": ('journaling', '3 min', [
        "Write what's going well right now",
        "Include who or what helped make it happen",
        "Keep it somewhere you can reread on a harder day",
    ]),
    'Write Frustrations Down': ('journaling', '3 min', [
        "Write everything that's frustrating you, unfiltered",
        "Don't edit or judge it",
        "Circle anything you can actually change",
    ]),
    'Write down your worries': ('journaling', '15 min', [
        "Write each worry as its own line",
        "Next to each, note: can I do anything about this today?",
        "Pick one small step for one worry, and let the rest sit on the page",
    ]),
}

class RecommendationEngine:
    def __init__(self):
        print("💡 Initializing Recommendation Engine...")
        
        # Action categories with detailed implementations
        self.action_types = {
            'breathing': {
                'name': 'Breathing Exercise',
                'icon': '🫁',
                'description': 'Guided breathing techniques'
            },
            'grounding': {
                'name': 'Grounding Technique', 
                'icon': '🌍',
                'description': 'Present-moment awareness exercises'
            },
            'mindfulness': {
                'name': 'Mindfulness Practice',
                'icon': '🧘',
                'description': 'Mindful awareness activities'
            },
            'movement': {
                'name': 'Physical Movement',
                'icon': '🏃',
                'description': 'Body-based interventions'
            },
            'journaling': {
                'name': 'Journaling',
                'icon': '📝',
                'description': 'Written reflection and expression'
            },
            'social': {
                'name': 'Social Connection',
                'icon': '👥',
                'description': 'Human connection activities'
            },
            'self-care': {
                'name': 'Self-Care',
                'icon': '🛁',
                'description': 'Personal care activities'
            },
            'audio': {
                'name': 'Audio Therapy',
                'icon': '🎵',
                'description': 'Sound-based interventions'
            },
            'visual': {
                'name': 'Visual Therapy',
                'icon': '👁️',
                'description': 'Visual stimulation activities'
            },
            'release': {
                'name': 'Emotional Release',
                'icon': '💥',
                'description': 'Safe emotional expression'
            },
            'focus': {
                'name': 'Focus Exercise',
                'icon': '🎯',
                'description': 'Attention and concentration'
            },
            'organization': {
                'name': 'Organization',
                'icon': '📋',
                'description': 'Structuring and planning'
            },
            'boundaries': {
                'name': 'Boundary Setting',
                'icon': '🚧',
                'description': 'Protecting personal limits'
            },
            'rest': {
                'name': 'Rest & Recovery',
                'icon': '😴',
                'description': 'Physical and mental rest'
            },
            'enjoyment': {
                'name': 'Fun & Enjoyment',
                'icon': '🎉',
                'description': 'Pleasurable activities'
            },
            'service': {
                'name': 'Service to Others',
                'icon': '🤝',
                'description': 'Helping and giving'
            },
            'planning': {
                'name': 'Planning',
                'icon': '📅',
                'description': 'Future-oriented activities'
            },
            'exploration': {
                'name': 'Exploration',
                'icon': '🔍',
                'description': 'Discovery and learning'
            },
            'purpose': {
                'name': 'Purpose & Meaning',
                'icon': '⭐',
                'description': 'Meaningful activities'
            },
            'action': {
                'name': 'Action',
                'icon': '⚡',
                'description': 'Active engagement'
            }
        }
        
        # Detailed action implementations
        self.action_implementations = {
            '3 Deep Breaths': {
                'type': 'breathing',
                'duration': '2 min',
                'instructions': [
                    "Sit comfortably and close your eyes",
                    "Breathe in slowly for 4 counts",
                    "Hold your breath for 4 counts", 
                    "Breathe out slowly for 6 counts",
                    "Repeat 3 times",
                    "Notice how you feel"
                ],
                'audio_guide': True,
                'difficulty': 'easy'
            },
            '5-4-3-2-1 Grounding': {
                'type': 'grounding',
                'duration': '3 min',
                'instructions': [
                    "Name 5 things you can see",
                    "Name 4 things you can touch",
                    "Name 3 things you can hear",
                    "Name 2 things you can smell",
                    "Name 1 thing you can taste",
                    "Take a deep breath and notice you're here"
                ],
                'audio_guide': True,
                'difficulty': 'easy'
            },
            'Quick Body Scan': {
                'type': 'mindfulness',
                'duration': '2 min',
                'instructions': [
                    "Start at the top of your head",
                    "Notice any tension or sensations",
                    "Move down to your shoulders",
                    "Check your chest and breathing",
                    "Notice your stomach area",
                    "Feel your legs and feet",
                    "Take a deep breath"
                ],
                'audio_guide': True,
                'difficulty': 'easy'
            },
            '10 Jumping Jacks': {
                'type': 'movement',
                'duration': '1 min',
                'instructions': [
                    "Stand with feet together",
                    "Jump up spreading legs shoulder-width apart",
                    "Raise arms overhead",
                    "Jump back to starting position",
                    "Repeat 10 times",
                    "Notice your increased energy"
                ],
                'audio_guide': False,
                'difficulty': 'easy'
            },
            'Scream into Pillow': {
                'type': 'release',
                'duration': '30 sec',
                'instructions': [
                    "Find a pillow or soft surface",
                    "Take a deep breath",
                    "Let out a loud scream into the pillow",
                    "Repeat 2-3 times",
                    "Notice the release of tension"
                ],
                'audio_guide': False,
                'difficulty': 'easy'
            },
            'Gentle Self-Hug': {
                'type': 'self-care',
                'duration': '1 min',
                'instructions': [
                    "Cross your arms over your chest",
                    "Give yourself a gentle hug",
                    "Feel the warmth and comfort",
                    "Take slow, deep breaths",
                    "Notice the feeling of self-compassion"
                ],
                'audio_guide': True,
                'difficulty': 'easy'
            },
            'Listen to Comforting Music': {
                'type': 'audio',
                'duration': '5 min',
                'instructions': [
                    "Choose calming, familiar music",
                    "Put on headphones if possible",
                    "Close your eyes and listen",
                    "Let the music wash over you",
                    "Notice any emotions that arise"
                ],
                'audio_guide': False,
                'difficulty': 'easy'
            },
            'Look at Happy Photos': {
                'type': 'visual',
                'duration': '3 min',
                'instructions': [
                    "Open your photo gallery",
                    "Find photos of happy memories",
                    "Look at each photo for 30 seconds",
                    "Remember how you felt in that moment",
                    "Let the positive feelings fill you"
                ],
                'audio_guide': False,
                'difficulty': 'easy'
            },
            'Brain Dump Everything': {
                'type': 'journaling',
                'duration': '5 min',
                'instructions': [
                    "Get a pen and paper",
                    "Write down everything on your mind",
                    "Don't worry about grammar or structure",
                    "Keep writing until you feel empty",
                    "Notice the mental clarity"
                ],
                'audio_guide': False,
                'difficulty': 'easy'
            },
            'Pick Just ONE Thing': {
                'type': 'focus',
                'duration': '2 min',
                'instructions': [
                    "Look at your to-do list or responsibilities",
                    "Choose just ONE thing to focus on",
                    "Write it down clearly",
                    "Commit to doing only that one thing",
                    "Feel the relief of simplification"
                ],
                'audio_guide': False,
                'difficulty': 'easy'
            }
        }
        
        for name, (action_type, duration, steps) in EXTRA_ACTION_GUIDES.items():
            self.action_implementations.setdefault(name, {
                'type': action_type,
                'duration': duration,
                'instructions': steps,
                'audio_guide': False,
                'difficulty': 'easy',
            })

        # Emergency resources
        self.emergency_resources = {
            'crisis_text_line': {
                'name': 'Crisis Text Line',
                'number': 'Text HOME to 741741',
                'description': 'Free, 24/7 crisis support via text',
                'url': 'https://www.crisistextline.org'
            },
            'national_suicide_prevention': {
                'name': '988 Suicide & Crisis Lifeline',
                'number': 'Call or text 988',
                'description': 'Free, 24/7 suicide and crisis support (US)',
                'url': 'https://988lifeline.org'
            },
            'mental_health_america': {
                'name': 'Mental Health America',
                'number': None,
                'description': 'Mental health resources and support',
                'url': 'https://www.mhanational.org'
            },
            'immediate_help': {
                'name': 'Emergency Services',
                'number': '911',
                'description': 'For immediate life-threatening emergencies',
                'url': None
            }
        }
        
        print("✅ Recommendation Engine ready!")
    
    def get_action_details(self, action_name: str) -> Dict:
        """Get detailed information about a specific action"""
        return self.action_implementations.get(action_name, {
            'type': 'general',
            'duration': '5 min',
            'instructions': ['Take a moment to breathe and center yourself'],
            'audio_guide': False,
            'difficulty': 'easy'
        })
    
    def get_action_type_info(self, action_type: str) -> Dict:
        """Get information about an action type"""
        return self.action_types.get(action_type, {
            'name': 'General Activity',
            'icon': '⭐',
            'description': 'A helpful activity'
        })
    
    def get_emergency_resources(self) -> Dict:
        """Get emergency resources"""
        return self.emergency_resources
    
    def format_action_for_ui(self, action: Dict) -> Dict:
        """Format an action for display in the UI"""
        action_details = self.get_action_details(action['action'])
        action_type_info = self.get_action_type_info(action_details['type'])
        
        return {
            'name': action['action'],
            'type': action_details['type'],
            'type_name': action_type_info['name'],
            'type_icon': action_type_info['icon'],
            'duration': action['duration'],
            'instructions': action_details['instructions'],
            'audio_guide': action_details['audio_guide'],
            'difficulty': action_details['difficulty'],
            'description': action_type_info['description']
        }
    
    def get_breathing_audio_script(self) -> List[str]:
        """Get script for breathing exercise audio guide"""
        return [
            "Welcome to your breathing exercise. Find a comfortable position.",
            "Close your eyes if that feels comfortable.",
            "We'll breathe together for three cycles.",
            "Breathe in slowly... one... two... three... four...",
            "Hold your breath... one... two... three... four...",
            "Breathe out slowly... one... two... three... four... five... six...",
            "That's one cycle. Let's do two more.",
            "Breathe in slowly... one... two... three... four...",
            "Hold your breath... one... two... three... four...",
            "Breathe out slowly... one... two... three... four... five... six...",
            "One more cycle.",
            "Breathe in slowly... one... two... three... four...",
            "Hold your breath... one... two... three... four...",
            "Breathe out slowly... one... two... three... four... five... six...",
            "Take a moment to notice how you feel.",
            "Thank you for taking this time for yourself."
        ]
    
    def get_grounding_audio_script(self) -> List[str]:
        """Get script for grounding exercise audio guide"""
        return [
            "Welcome to the 5-4-3-2-1 grounding exercise.",
            "This will help you feel more present and centered.",
            "Let's start with what you can see.",
            "Look around and name 5 things you can see.",
            "Take your time with each one.",
            "Now, notice 4 things you can touch.",
            "Feel the texture, temperature, and sensation of each.",
            "Next, listen for 3 things you can hear.",
            "Notice both near and far sounds.",
            "Now, notice 2 things you can smell.",
            "Take a gentle breath in through your nose.",
            "Finally, notice 1 thing you can taste.",
            "It might be the taste in your mouth right now.",
            "Take a deep breath and notice that you are here, in this moment.",
            "You are safe and present."
        ]
    
    def get_body_scan_audio_script(self) -> List[str]:
        """Get script for body scan audio guide"""
        return [
            "Welcome to your body scan exercise.",
            "This will help you connect with your body and release tension.",
            "Start by finding a comfortable position.",
            "Close your eyes and take a deep breath.",
            "Begin at the top of your head.",
            "Notice any sensations there - tension, warmth, or anything else.",
            "Move your attention to your forehead.",
            "Notice any tightness or relaxation.",
            "Now your eyes and the muscles around them.",
            "Let them soften and relax.",
            "Move to your jaw.",
            "Notice if it's clenched or relaxed.",
            "Let your jaw drop slightly.",
            "Now your shoulders.",
            "Notice if they're tense or relaxed.",
            "Let them drop and relax.",
            "Move to your chest.",
            "Notice your breathing.",
            "Feel your chest rise and fall.",
            "Now your stomach area.",
            "Notice any sensations there.",
            "Move to your legs.",
            "Feel the weight of your legs.",
            "Finally, notice your feet.",
            "Feel them connected to the ground.",
            "Take a deep breath and notice how your whole body feels.",
            "Thank you for taking this time for yourself."
        ]
    
    def save_check_in(self, emotion_data: Dict, user_responses: Dict) -> str:
        """Save a check-in session to history"""
        try:
            # Create history directory if it doesn't exist
            history_dir = "check_in_history"
            if not os.path.exists(history_dir):
                os.makedirs(history_dir)
            
            # Create filename with timestamp
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = f"{history_dir}/check_in_{timestamp}.json"
            
            # Prepare data to save
            check_in_data = {
                'timestamp': datetime.now().isoformat(),
                'emotion': emotion_data['emotion'],
                'emotion_name': emotion_data['emotion_name'],
                'confidence': emotion_data['confidence'],
                'indicators': emotion_data['indicators'],
                'user_responses': user_responses,
                'immediate_actions': emotion_data['immediate_actions'],
                'short_term_actions': emotion_data['short_term_actions']
            }
            
            # Save to file
            with open(filename, 'w') as f:
                json.dump(check_in_data, f, indent=2)
            
            return filename
            
        except Exception as e:
            print(f"Error saving check-in: {e}")
            return None
    
    def load_check_in_history(self, limit: int = 10) -> List[Dict]:
        """Load recent check-in history"""
        try:
            history_dir = "check_in_history"
            if not os.path.exists(history_dir):
                return []
            
            # Get all check-in files
            files = [f for f in os.listdir(history_dir) if f.startswith('check_in_') and f.endswith('.json')]
            files.sort(reverse=True)  # Most recent first
            
            # Load recent check-ins
            check_ins = []
            for filename in files[:limit]:
                filepath = os.path.join(history_dir, filename)
                try:
                    with open(filepath, 'r') as f:
                        check_in_data = json.load(f)
                        check_ins.append(check_in_data)
                except Exception as e:
                    print(f"Error loading {filename}: {e}")
                    continue
            
            return check_ins
            
        except Exception as e:
            print(f"Error loading check-in history: {e}")
            return []

# Test the recommendation engine
if __name__ == "__main__":
    engine = RecommendationEngine()
    
    print("MoodLens Recommendation Engine")
    print("=" * 40)
    
    # Test action details
    action = {'action': '3 Deep Breaths', 'type': 'breathing', 'duration': '2 min'}
    formatted = engine.format_action_for_ui(action)
    print(f"Action: {formatted['name']}")
    print(f"Type: {formatted['type_icon']} {formatted['type_name']}")
    print(f"Duration: {formatted['duration']}")
    print(f"Instructions: {formatted['instructions'][:2]}...")
    print()
    
    # Test emergency resources
    resources = engine.get_emergency_resources()
    print("Emergency Resources:")
    for key, resource in resources.items():
        print(f"- {resource['name']}: {resource['number']}")

