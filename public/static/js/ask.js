// The three questions about whether MoodLens helped, shared by both check-ins:
// how well did they know their feeling before and now (right away), did an action help
// (after trying it), and did
// naming the feeling help (on the next visit, once there's been time to tell).
// Each page counts only the first answer. After the ratings, people are also asked,
// one time, what they’d change, or what would have helped if their rating didn’t go up.

(function () {
    const Store = window.MoodLensStore;
    const { countAnswer, countStep, sendFeedback } = window.MoodLensSettings;
    const HELPED = [['Yes', 1], ['A little', 0.5], ['Not really', 0]];
    const CLARITY = [['No idea', 1], ['A little', 2], ['Somewhat', 3], ['Mostly', 4], ['Exactly', 5]];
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
    // `colour` is the word's mood colour, for the shapes beside the answers.
    function askClarity(state, colour) {
        if (state.clarityCounted) return;
        const sheet = document.getElementById('claritySheet');
        const done = document.getElementById('clarityDone');
        const title = document.getElementById('clarityTitle');
        const back = document.getElementById('clarityBack');
        const rating = {};
        title.className = `section-title mood-${colour || 'grey'}`;
        // One question at a time: before, then now.
        const QUESTIONS = {
            clarityBefore: '<mark>Before</mark> this check-in, how well did you know what you were feeling?',
            clarityNow: 'And <mark>now</mark>, how well do you know what you’re feeling?'
        };
        const show = (id) => {
            Object.keys(QUESTIONS).forEach(q => { document.getElementById(q).hidden = q !== id; });
            title.innerHTML = QUESTIONS[id];
            // The row keeps its place, so the answers don't jump between the two.
            const first = id === 'clarityBefore';
            document.getElementById('clarityCount').hidden = !first;
            back.hidden = done.hidden = first;
        };
        Object.keys(QUESTIONS).forEach((id) => {
            const box = document.getElementById(id);
            ask(box, id === 'clarityBefore' ? 'Before' : 'Now', CLARITY, null, (value) => {
                rating[id] = value;
                done.disabled = !rating.clarityNow;
                // A beat, so the choice is visible.
                if (id === 'clarityBefore') setTimeout(() => { show('clarityNow'); title.focus(); }, 300);
            });
            box.querySelector('.ask-title').remove();
            // Each answer shows itself: a shape that goes from blurry to clear.
            box.querySelectorAll('.chip').forEach((chip, i) => {
                const shape = document.createElement('span');
                shape.className = `clear-shape mood-${colour || 'grey'}`;
                chip.prepend(shape);
                // Drawn blurry and held still. A CSS blur left stray lines around it on an iPhone.
                window.MoodLensShape.live(shape, { energy_level: 'moderate' }, { soft: [15, 10, 6, 2.8, 0][i] }).pause(true);
            });
            box.querySelector('.chips').setAttribute('aria-labelledby', 'clarityTitle');
        });
        done.disabled = true;
        back.onclick = () => { show('clarityBefore'); title.focus(); };
        showStep('clarity');
        show('clarityBefore');
        done.onclick = () => {
            countStep(`clarity_${rating.clarityBefore}_${rating.clarityNow}`);
            state.clarityCounted = true;
            // Someone who was already at "Exactly" had no room to go up.
            const flat = rating.clarityNow <= rating.clarityBefore && rating.clarityNow < 5;
            const question = flat ? 'helped' : ASK_WHEN_UP ? 'change' : null;
            if (window.MOODLENS_ACCOUNTS && question && !Store.settings()[FEEDBACK[question].asked]) askFeedback(sheet, FEEDBACK[question]);
            else sheet.close();
        };
        sheet.showModal();
        title.focus();
    }

    // For someone who can't choose a word: what's in the way, and what might help.
    // Only the first answer in a check-in counts. `showAll` opens the full list.
    const STUCK = [
        ['None of them fit', 'fit'],
        ['I’m not sure how I feel', 'unsure', 'That’s okay. Pick the one that feels closest for now. You can change it after.'],
        ['I don’t know what some of them mean', 'meaning', 'Each word has a meaning and an example under it. Go by the example that sounds most like you.'],
        ['There are too many', 'many', 'Try just the first few. They match your answers best.'],
        ['I’d rather not pick one', 'skip', 'That’s fine. You can stop here.']
    ];
    function askStuck(state, showAll) {
        const sheet = document.getElementById('stuckSheet');
        const help = document.getElementById('stuckHelp');
        help.textContent = '';
        ask(document.getElementById('stuckAsk'), 'What’s making it hard to pick a word?', STUCK, null, (reason) => {
            if (!state.stuck) countStep(`stuck_${reason}`);
            state.stuck = true;
            if (reason === 'fit') {
                sheet.close();
                showAll();
            } else {
                help.textContent = STUCK.find(([, r]) => r === reason)[2];
            }
        });
        sheet.showModal();
    }

    function showStep(name) {
        ['clarity', 'feedback'].forEach(step => { document.getElementById(`${step}Step`).hidden = step !== name; });
        document.getElementById('claritySheet').setAttribute('aria-labelledby', `${name}Title`);
    }

    // One question after the ratings, depending on whether they went up. Each is asked once in
    // each browser, so later check-ins end sooner.
    const ASK_WHEN_UP = true; // false: only people whose rating didn't go up are asked
    const FEEDBACK = {
        change: { kind: 'change', asked: 'feedback_asked', title: 'What’s one thing you’d change about this check-in?' },
        helped: { kind: 'naming', asked: 'helped_asked', title: 'What would have helped you name it better?' }
    };
    function askFeedback(sheet, { kind, asked, title }) {
        const form = document.getElementById('feedbackStep');
        const text = document.getElementById('feedbackText');
        const send = document.getElementById('feedbackSend');
        const status = document.getElementById('feedbackStatus');
        document.getElementById('feedbackTitle').textContent = title;
        Store.saveSettings({ [asked]: true });
        // Nobody watches these messages, so one that sounds like a crisis gets support
        // lines and isn't sent.
        const check = () => {
            const crisis = window.MoodLensCrisisHelp.watchForCrisis(document.getElementById('feedbackHelp'), text.value) !== 'none';
            status.textContent = crisis ? 'This hasn’t been sent. Nobody can reply to messages here.' : '';
            send.disabled = crisis || !text.value.trim();
        };
        text.oninput = check;
        document.getElementById('feedbackSkip').onclick = () => sheet.close();
        form.onsubmit = async (event) => {
            event.preventDefault();
            send.disabled = true;
            status.textContent = 'Sending…';
            if (!await sendFeedback(text.value.trim(), kind)) {
                status.textContent = 'That didn’t send. You can try again or skip.';
                send.disabled = false;
                return;
            }
            sheet.close();
        };
        check();
        showStep('feedback');
        aboveKeyboard(sheet);
        // Not the text box: on a phone that would open the keyboard before they've read the question.
        document.getElementById('feedbackTitle').focus();
    }

    // A phone's keyboard covers the bottom of the page, where sheets sit. Keep this one above it.
    function aboveKeyboard(sheet) {
        const view = window.visualViewport;
        if (!view) return;
        const fit = () => {
            const covered = innerHeight - view.height - view.offsetTop;
            const open = innerWidth < 640 && view.scale === 1 && covered > 100;
            sheet.style.marginBottom = open ? `${covered}px` : '';
            sheet.style.maxHeight = open ? `${view.height}px` : '';
        };
        view.addEventListener('resize', fit);
        view.addEventListener('scroll', fit);
        sheet.addEventListener('close', () => {
            view.removeEventListener('resize', fit);
            view.removeEventListener('scroll', fit);
            sheet.style.marginBottom = sheet.style.maxHeight = '';
        }, { once: true });
    }

    // Actions are remembered by name; one from a word card goes by its text.
    const actionName = (text) => text.replace(/\.$/, '');

    // Add an action's rating to a saved check-in, and count it the first time.
    function rateAction(record, name, value) {
        record.actions_feedback = record.actions_feedback || {};
        if (record.actions_feedback[name] === undefined) countAnswer('action', value);
        record.actions_feedback[name] = value;
    }

    // Their shape opens out from behind the answer, once.
    function bloomFrom(chip) {
        const petals = document.createElement('span');
        petals.className = 'petals';
        petals.setAttribute('aria-hidden', 'true');
        petals.innerHTML = window.MoodLensShape.shapeSVG({ energy_level: 'moderate' });
        petals.style.left = `${chip.offsetLeft + chip.offsetWidth / 2}px`;
        petals.style.top = `${chip.offsetTop + chip.offsetHeight / 2}px`;
        petals.addEventListener('animationend', () => petals.remove());
        chip.parentElement.prepend(petals);
    }

    const TRIED = {
        1: 'Glad it helped. Keep this one in mind for next time.',
        0.5: 'A little still counts.',
        0: 'That’s okay. Not everything works every time.'
    };

    // "I tried it" first, so nobody is asked about something they haven't done.
    // Every answer gets a reply, and can still be changed. `another` offers something else.
    function askTried(box, current, answered, another) {
        const question = () => {
            const reply = document.createElement('p');
            reply.className = 'tried-reply';
            reply.setAttribute('role', 'status');
            const chips = ask(box, 'Did it help?', HELPED, current, (value) => {
                answered(value);
                reply.replaceChildren(TRIED[value]);
                if (value === 0 && another) {
                    const more = document.createElement('button');
                    more.type = 'button';
                    more.className = 'link';
                    more.textContent = 'Try something else';
                    more.addEventListener('click', another);
                    reply.append(' ', more);
                }
                reply.classList.remove('refocus');
                void reply.offsetWidth;
                reply.classList.add('refocus');
                reply.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                box.querySelectorAll('.petals').forEach(old => old.remove());
                if (value === 1) bloomFrom(chips.querySelector('[aria-pressed="true"]'));
            });
            box.append(reply);
            return chips;
        };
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

    window.MoodLensAsk = { askClarity, askStuck, askTried, askLater, rateAction, actionName };
})();
