# MoodLens

**Find the exact word for how you feel.**

"I'm fine" doesn't say much. MoodLens is a short check-in for college students that helps you get from "fine" to something closer, like "swamped", "left out" or "hopeful".

**[Try MoodLens](https://trymoodlens.vercel.app)**. It's free, and you don't need an account.

## What you can do

- **Check in.** Answer four quick questions, write a little if you like, and pick the word that fits.
- **Name it yourself.** Already have a word? Type it and see if there's a closer one.
- **Explore words.** See what each feeling means, with an everyday example.
- **See your patterns.** Look back at your last four weeks and what helped.
- **Take a breather.** Try short breathing and grounding exercises.

You can also add your voice or face to a check-in. That's always optional.

MoodLens suggests, and you decide. It isn't a diagnosis or a replacement for care, and if things feel heavy, "Get help now" is at the top of every page.

## Your privacy

- Photos and voice recordings never leave your device.
- What you write in the guided check-in goes to MoodLens's server to suggest a word, and isn't saved.
- Your history stays in your browser unless you sign in and choose to save it.
- AI, which uses an outside service to suggest words and spot signs of crisis, is off until you turn it on.
- You can download or delete your data whenever you like.

The [privacy page](https://trymoodlens.vercel.app/privacy) has the details.

## Run it yourself

You need Python 3.10 or newer.

```bash
git clone https://github.com/aradhyasultania/moodlens.git
cd moodlens
python3 -m venv moodlens-env
source moodlens-env/bin/activate      # Windows: moodlens-env\Scripts\activate
pip install -r requirements.txt
python moodlens_simplified.py
```

Then open http://localhost:5001.

MoodLens is built with Python, Flask and plain JavaScript. The [developer notes](docs/development.md) cover how it works, settings, tests and deployment.

## Contributing

Ideas, issues and pull requests are welcome.

## License

[MIT](LICENSE). The text model is MIT too, and the fonts use the [SIL Open Font License](public/static/fonts/OFL.txt).
