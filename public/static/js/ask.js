// The three questions about whether MoodLens helped, shared by both check-ins:
// does the word fit (right away), did an action help (after trying it), and did
// naming the feeling help (on the next visit, once there's been time to tell).
// Each page counts only the first answer.

(function () {
    const Store = window.MoodLensStore;
    const { countAnswer } = window.MoodLensSettings;
    const HELPED = [['Yes', 1], ['A little', 0.5], ['Not really', 0]];
    const FITS = [['Yes', 1], ['Mostly', 0.5], ['Not really', 0]];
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
    // for one check-in, so trying another word doesn't count twice.
    function askFit(box, state) {
        const reply = document.createElement('p');
        reply.className = 'small';
        reply.setAttribute('role', 'status');
        ask(box, 'Does this word fit how you feel?', FITS, null, (value) => {
            if (!state.fitCounted) countAnswer('fit', value);
            state.fitCounted = true;
            reply.textContent = value === 0 ? 'Good to know. “Change word” lets you try another.' : '';
        });
        box.append(reply);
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
    function askLater(box) {
        const last = Store.history().slice(-1)[0];
        const due = last && last.chosen_word && last.naming_helped === undefined
            && Store.settings().later_skipped !== last.timestamp
            && Date.now() - new Date(last.timestamp) >= HOUR;
        box.hidden = !due;
        if (!due) return;
        const chips = ask(box, `Last time, you felt ${last.chosen_word}. Did naming it help?`, HELPED, null, (value) => {
            countAnswer('later', value);
            const thanks = document.createElement('p');
            thanks.setAttribute('role', 'status');
            thanks.textContent = 'Thanks. That’s saved in your patterns.';
            box.replaceChildren(thanks);
            Store.updateCheckIn(last.timestamp, r => { r.naming_helped = value; });
        });
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn quiet';
        skip.textContent = 'Skip';
        skip.addEventListener('click', () => {
            Store.saveSettings({ later_skipped: last.timestamp });
            box.hidden = true;
        });
        chips.append(skip);
    }

    window.MoodLensAsk = { askFit, askTried, askLater, rateAction, actionName };
})();
