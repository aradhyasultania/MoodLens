// The three questions about whether MoodLens helped, shared by both check-ins:
// how well did they know their feeling before and now (right away), did an action help
// (after trying it), and did
// naming the feeling help (on the next visit, once there's been time to tell).
// Each page counts only the first answer.

(function () {
    const Store = window.MoodLensStore;
    const { countAnswer, countStep } = window.MoodLensSettings;
    const HELPED = [['Yes', 1], ['A little', 0.5], ['Not really', 0]];
    const CLARITY = [1, 2, 3, 4, 5].map(n => [String(n), n]);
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

    // Right after locking in. Both ratings count together, as one step, so nothing is
    // counted if they close it. They aren't kept. `state` lasts for one check-in, so
    // trying another word doesn't count twice.
    function askClarity(state) {
        if (state.clarityCounted) return;
        const sheet = document.getElementById('claritySheet');
        const done = document.getElementById('clarityDone');
        const rating = {};
        done.disabled = true;
        [['clarityBefore', 'Before this check-in'], ['clarityNow', 'Now']].forEach(([id, when]) => {
            const box = document.getElementById(id);
            ask(box, when, CLARITY, null, (value) => {
                rating[id] = value;
                done.disabled = !(rating.clarityBefore && rating.clarityNow);
            });
            const [lowest, , , , highest] = box.querySelectorAll('.chip');
            lowest.setAttribute('aria-label', '1, no idea');
            highest.setAttribute('aria-label', '5, exactly');
        });
        // Said once, above the numbers both rows line up under.
        const ends = document.createElement('p');
        ends.className = 'scale-ends';
        ends.setAttribute('aria-hidden', 'true');
        ends.innerHTML = '<span>No idea</span><span>Exactly</span>';
        document.querySelector('#clarityBefore .chips').before(ends);
        done.onclick = () => {
            countStep(`clarity_${rating.clarityBefore}_${rating.clarityNow}`);
            state.clarityCounted = true;
            sheet.close();
        };
        sheet.showModal();
        sheet.querySelector('.chip').focus();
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
        let answered = false;
        ask(box, `Last time, you felt ${last.chosen_word}. Did naming it help?`, HELPED, null, (value) => {
            if (answered) return;
            answered = true;
            box.style.pointerEvents = 'none';
            countAnswer('later', value);
            Store.updateCheckIn(last.timestamp, r => { r.naming_helped = value; });
            // A beat, so the choice is visible.
            setTimeout(() => {
                box.style.pointerEvents = '';
                done(true);
            }, 550);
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

    window.MoodLensAsk = { askClarity, askTried, askLater, rateAction, actionName };
})();
