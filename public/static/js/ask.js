// The three questions about whether MoodLens helped, shared by both check-ins:
// did MoodLens find a clearer word (right away), did an action help (after trying it), and did
// naming the feeling help (on the next visit, once there's been time to tell).
// Each page counts only the first answer.

(function () {
    const Store = window.MoodLensStore;
    const { countAnswer, countStep } = window.MoodLensSettings;
    const HELPED = [['Yes', 1], ['A little', 0.5], ['Not really', 0]];
    const CLEARER = [['Yes', 'yes'], ['About the same', 'same'], ['No', 'no']];
    const HOUR = 60 * 60 * 1000;

    // Fill `box` with a question and its answers. `answered` gets each choice.
    function ask(box, question, choices, current, answered) {
        const title = document.createElement('h3');
        title.className = 'ask-title';
        title.id = `${box.id}Title`;
        title.textContent = question;
        const chips = document.createElement('div');
        chips.className = 'chips';
        chips.setAttribute('role', 'group');
        chips.setAttribute('aria-labelledby', title.id);
        chips.append(...choices.map(([label, value]) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'chip';
            chip.textContent = label;
            chip.setAttribute('aria-pressed', String(value === current));
            chip.addEventListener('click', () => {
                chips.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
                answered(value);
            });
            return chip;
        }));
        box.replaceChildren(title, chips);
        return chips;
    }

    // Right after locking in. The answer is only counted, not kept. `state` lasts
    // for one check-in, so trying another word doesn't count twice. `done` gets
    // whether they'd like to pick another word.
    function askClearer(box, state, done) {
        ask(box, 'Is this a clearer word than you’d have come up with on your own?', CLEARER, null, (value) => {
            if (!state.clearerCounted) countStep(`clearer_${value}`);
            state.clearerCounted = true;
            if (value !== 'no') return done(false);
            const title = document.createElement('h3');
            title.className = 'ask-title';
            title.textContent = 'Want to try another word?';
            const buttons = document.createElement('div');
            buttons.className = 'chips';
            buttons.append(...[['Pick another word', true], ['Keep this one', false]].map(([label, another]) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'btn';
                button.textContent = label;
                button.addEventListener('click', () => done(another));
                return button;
            }));
            box.replaceChildren(title, buttons);
            buttons.firstChild.focus();
        });
    }

    // Actions are remembered by name; one from a word card goes by its text.
    const actionName = (text) => text.replace(/\.$/, '');

    // Add an action's rating to a saved check-in, and count it the first time.
    function rateAction(record, name, value) {
        record.actions_feedback = record.actions_feedback || {};
        if (record.actions_feedback[name] === undefined) countAnswer('action', value);
        record.actions_feedback[name] = value;
    }

    // "I tried it" first, so nobody is asked about something they haven't done.
    function askTried(box, current, answered) {
        const question = () => ask(box, 'Did it help?', HELPED, current, answered);
        if (current !== undefined) return question();
        const tried = document.createElement('button');
        tried.type = 'button';
        tried.className = 'btn';
        tried.textContent = 'I tried it';
        tried.addEventListener('click', () => question().querySelector('.chip').focus());
        box.replaceChildren(tried);
    }

    // On a later visit, about the last word. Skipping it is remembered.
    // `done` gets whether they answered.
    function askLater(box, done) {
        const last = Store.history().slice(-1)[0];
        const due = last && last.chosen_word && last.naming_helped === undefined
            && Store.settings().later_skipped !== last.timestamp
            && Date.now() - new Date(last.timestamp) >= HOUR;
        box.hidden = !due;
        if (!due) return;
        ask(box, `Last time, you felt ${last.chosen_word}. Did naming it help?`, HELPED, null, (value) => {
            countAnswer('later', value);
            Store.updateCheckIn(last.timestamp, r => { r.naming_helped = value; });
            done(true);
        });
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn quiet';
        skip.textContent = 'Skip';
        skip.addEventListener('click', () => {
            Store.saveSettings({ later_skipped: last.timestamp });
            done(false);
        });
        box.append(skip);
    }

    window.MoodLensAsk = { askClearer, askTried, askLater, rateAction, actionName };
})();
