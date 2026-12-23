// The three questions about whether MoodLens helped, shared by both check-ins:
// how well did they know their feeling before and now (right away), did an action help
// (once they've done it, often on the next visit), and did naming the feeling help
// (on the next visit, once there's been time to tell).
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

    // They've only just read the action, so first they say they'll try it, and their
    // next visit asks how it went. `action` is from a word card; `when` is the check-in.
    function askTry(box, action, when, current, answered) {
        const name = actionName(action.text);
        const question = () => ask(box, 'Did it help?', HELPED, current, (value) => {
            if (planned()) Store.saveSettings({ trying: null });
            answered(name, value);
        });
        const planned = () => {
            const plan = Store.settings().trying;
            return plan && plan.name === name && plan.timestamp === when;
        };
        const button = (label, kind, clicked) => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = `btn ${kind}`;
            el.textContent = label;
            el.addEventListener('click', clicked);
            return el;
        };
        const promised = () => {
            const note = document.createElement('p');
            note.className = 'try-note';
            note.tabIndex = -1;
            note.textContent = 'Good. Next time you’re here, we’ll ask if it helped.';
            box.replaceChildren(note, button('I’ve already done it', 'quiet', () => question().querySelector('.chip').focus()));
            return note;
        };
        if (current !== undefined) return question();
        if (planned()) return promised();
        box.replaceChildren(button('I’ll try this', '', () => {
            Store.saveSettings({ trying: { name, title: action.title, timestamp: when, at: Date.now() } });
            promised().focus({ preventScroll: true });
        }));
    }

    // On a later visit: did naming the last word help, then did the action they said
    // they'd try. One at a time; skipping is remembered. `done` gets whether they answered.
    function askLater(box, done) {
        const settings = Store.settings();
        const past = (time) => Date.now() - new Date(time) >= HOUR;
        const last = Store.history().slice(-1)[0];
        const naming = last && last.chosen_word && last.naming_helped === undefined
            && settings.later_skipped !== last.timestamp && past(last.timestamp);
        const plan = settings.trying;
        const trying = !naming && plan && past(plan.at) && Store.history().some(r => r.timestamp === plan.timestamp);
        box.hidden = !naming && !trying;
        if (box.hidden) return;

        let answered = false;
        const once = (save) => (value) => {
            if (answered) return;
            answered = true;
            box.style.pointerEvents = 'none';
            save(value);
            // A beat, so the choice is visible.
            setTimeout(() => {
                box.style.pointerEvents = '';
                done(true);
            }, 450);
        };
        if (naming) {
            ask(box, `Last time, you felt ${last.chosen_word}. Did naming it help?`, HELPED, null, once((value) => {
                countAnswer('later', value);
                Store.updateCheckIn(last.timestamp, r => { r.naming_helped = value; });
            }));
        } else {
            ask(box, `Last time, your plan was: ${plan.title[0].toLowerCase()}${plan.title.slice(1)}. Did it help?`, HELPED, null, once((value) => {
                Store.updateCheckIn(plan.timestamp, r => rateAction(r, plan.name, value));
                Store.saveSettings({ trying: null });
            }));
        }
        const skip = document.createElement('button');
        skip.type = 'button';
        skip.className = 'btn quiet';
        skip.textContent = naming ? 'Skip' : 'I didn’t try it';
        skip.addEventListener('click', () => {
            Store.saveSettings(naming ? { later_skipped: last.timestamp } : { trying: null });
            done(false);
        });
        box.append(skip);
    }

    window.MoodLensAsk = { askClarity, askTry, askLater, rateAction, actionName };
})();
