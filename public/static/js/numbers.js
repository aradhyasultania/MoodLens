// The owner's private page of site totals. The database decides who may read them.

(function (root) {
    const ENOUGH = 20; // fewer answers than this is too few for a percentage to mean much

    const percent = (part, whole) => whole ? `${Math.round(part / whole * 100)}%` : '–';

    const average = (sum, count) => count ? (sum / count).toFixed(1) : '–';
    // From the rounded averages, so the three figures always agree.
    const change = ({ before, now, all }) => {
        if (!all) return '–';
        const by = (average(now, all) - average(before, all)).toFixed(1);
        return by > 0 ? `+${by}` : by.replace('-', '−').replace('−0.0', '0.0');
    };

    // Add up each step over rows of { day, step, total }.
    function addUp(rows) {
        const sum = {};
        rows.forEach(({ step, total }) => { sum[step] = (sum[step] || 0) + total; });
        const n = (step) => sum[step] || 0;
        const answers = (question) => {
            const [yes, partly, no] = ['yes', 'little', 'no'].map(answer => n(`${question}_${answer}`));
            return { yes, partly, no, good: yes + partly, all: yes + partly + no };
        };
        // One step for each pair of ratings: clarity_2_4 is 2 before and 4 now.
        const clarity = { all: 0, up: 0, same: 0, down: 0, before: 0, now: 0 };
        [1, 2, 3, 4, 5].forEach(before => [1, 2, 3, 4, 5].forEach(now => {
            const times = n(`clarity_${before}_${now}`);
            clarity.all += times;
            clarity[now > before ? 'up' : now < before ? 'down' : 'same'] += times;
            clarity.before += before * times;
            clarity.now += now * times;
        }));
        return {
            clarity, people: n('first_check_in'), returned: n('returned'), cameBack: n('came_back'),
            started: n('started'), finished: n('finished'), lockedIn: n('locked_in'), named: n('named'),
            checkIns: n('finished') + n('named'),
            // Asked for part of December 23, 2026, before the ratings.
            clearer: { yes: n('clearer_yes'), same: n('clearer_same'), no: n('clearer_no'), good: n('clearer_yes'), all: n('clearer_yes') + n('clearer_same') + n('clearer_no') },
            action: answers('action'), later: answers('later'),
            ai: { shown: n('ai_shown'), picked: n('ai_picked'), namedShown: n('ai_named_shown'), namedPicked: n('ai_named_picked') }
        };
    }

    // The figures in the order they answer: who came, how far they got, did it help.
    function groups(t, accounts) {
        const question = (text, answers, when) => [text, percent(answers.good, answers.all),
            `${answers.all ? `${answers.yes} yes, ${answers.partly} a little, ${answers.no} not really.` : 'No answers yet.'} ${when}`];
        return [
            ['Who is using MoodLens', 'Everyone who finished a check-in, with or without an account.', [
                ['New people', t.people, 'Finished their first check-in.'],
                ['Check-ins finished', t.checkIns, `${t.finished} by answering the questions, ${t.named} through “I have a word”.`],
                ['Came back', t.returned, 'Checked in again an hour or more after their last time. Each person counts once.'],
                ['Came back after a week', t.cameBack, 'Checked in again 7 or more days after their first time. Each person counts once.'],
                ['Accounts', accounts, 'Signed up, not counting you. This one is always all time.']
            ]],
            ['How far people get', 'The check-in with questions, from start to end. A big drop shows where people leave.', [
                ['1. Started', t.started, 'Opened the first question.'],
                ['2. Finished', t.finished, `Answered the questions and saw their words. That’s ${percent(t.finished, t.started)} of check-ins started.`],
                ['3. Locked in a word', t.lockedIn, `Chose the word that fits. That’s ${percent(t.lockedIn, t.finished)} of check-ins finished.`]
            ]],
            ['Do people know their feelings better?', 'After locking in a word, people rate how well they knew what they were feeling, from 1 (no idea) to 5 (exactly). They can skip it.', [
                ['Rating went up', t.clarity.all ? `${t.clarity.up} of ${t.clarity.all}` : '–',
                    t.clarity.all ? `${percent(t.clarity.up, t.clarity.all)} of rated check-ins. ${t.clarity.same} stayed the same, ${t.clarity.down} went down.` : 'No ratings yet.'],
                ['Before the check-in', average(t.clarity.before, t.clarity.all), 'The average rating, out of 5.'],
                ['Now', average(t.clarity.now, t.clarity.all), 'The average right after, out of 5.'],
                ['Change', change(t.clarity), 'Now minus before.']
            ]],
            ['Is it helping?', 'Each percentage is the share of answers that were “Yes” or “A little”. People can skip these questions.', [
                question('Did the action help?', t.action, 'Asked after someone tries a suggested action.'),
                question('Did naming it help?', t.later, 'Asked about their last word, the next time they visit.'),
                // Only there if someone answered it.
                ...(t.clearer.all ? [['Earlier question: Is this a clearer word than you’d have come up with on your own?', percent(t.clearer.good, t.clearer.all),
                    `${t.clearer.yes} yes, ${t.clearer.same} about the same, ${t.clearer.no} no. Only “Yes” counts here.`]] : [])
            ]],
            ['Do people pick the AI’s words?', 'Only check-ins where someone said yes to AI, wrote something, and the AI had words to suggest.', [
                ['Picked an AI word', percent(t.ai.picked, t.ai.shown), `${t.ai.picked} of ${t.ai.shown} check-ins with questions. The AI’s words were on the page when they locked in a word.`],
                ['Switched to an AI word', percent(t.ai.namedPicked, t.ai.namedShown), `${t.ai.namedPicked} of ${t.ai.namedShown} “I have a word” check-ins. Here the AI suggests words only after they’ve chosen their own, so expect this to be lower.`]
            ]]
        ];
    }

    // One line that is true as written, or why it's too early for one.
    function resumeLine(t) {
        if (t.people < ENOUGH) return `Not enough people to quote yet. A line you can copy shows up here at ${ENOUGH} people, and you have ${t.people}.`;
        const parts = [`${t.people} people completed ${t.checkIns} emotional check-ins`];
        if (t.started >= ENOUGH) parts.push(`${percent(t.finished, t.started)} of guided check-ins were finished`);
        if (t.clarity.all >= ENOUGH) parts.push(`people reported that how well they knew what they were feeling went from an average of ${average(t.clarity.before, t.clarity.all)} to ${average(t.clarity.now, t.clarity.all)} out of 5 across ${t.clarity.all} rated check-ins, and rose in ${percent(t.clarity.up, t.clarity.all)} of them`);
        if (t.action.all >= ENOUGH) parts.push(`${percent(t.action.good, t.action.all)} of ${t.action.all} answers said a suggested action helped at least a little`);
        if (t.later.all >= ENOUGH) parts.push(`${percent(t.later.good, t.later.all)} of ${t.later.all} answers on a later visit said naming the feeling had helped at least a little`);
        return `Built and launched MoodLens: ${parts.join('; ')}.`;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { addUp, groups, resumeLine };
        return;
    }

    const $ = (id) => document.getElementById(id);
    const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    const share = ({ good, all }) => all ? `${good} of ${all}` : '–';
    const dayName = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    function fill(table, byDay, columns) {
        const row = (tag, cells) => {
            const tr = document.createElement('tr');
            tr.append(...cells.map(cell => make(tag, cell)));
            return tr;
        };
        table.replaceChildren(row('th', ['Day', ...Object.keys(columns)]),
            ...byDay.map(([day, t]) => row('td', [day, ...Object.values(columns).map(value => value(t))])));
    }

    let data = null;

    function show(days) {
        // The database's days are New York days.
        const from = new Date(Date.now() - (days - 1) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
        const rows = days ? data.days.filter(r => r.day >= from) : data.days;
        $('figures').replaceChildren(...groups(addUp(rows), data.accounts).flatMap(([title, about, figures]) => {
            const list = document.createElement('dl');
            list.className = 'figures';
            list.append(...figures.map(([name, value, note]) => {
                const box = document.createElement('div');
                box.append(make('dt', name), make('dd', value), make('p', note));
                return box;
            }));
            return [Object.assign(make('h2', title), { className: 'section-title' }), make('p', about), list];
        }));

        const notes = data.feedback.filter(f => !days || f.day >= from);
        $('feedback').replaceChildren(...notes.map(({ day, message }) => {
            const item = document.createElement('li');
            item.append(make('p', message), Object.assign(make('p', dayName(day)), { className: 'small' }));
            return item;
        }));
        $('noFeedback').hidden = notes.length > 0;

        const byDay = [...new Set(rows.map(r => r.day))].map(day => [dayName(day), addUp(rows.filter(r => r.day === day))]);
        fill($('days'), byDay, {
            'New people': t => t.people, 'Started': t => t.started, 'Finished': t => t.finished, 'Locked in a word': t => t.lockedIn,
            '“I have a word”': t => t.named, 'Came back': t => t.returned, 'After a week': t => t.cameBack
        });
        fill($('dayAnswers'), byDay, {
            'Clarity before': t => average(t.clarity.before, t.clarity.all), 'Clarity now': t => average(t.clarity.now, t.clarity.all), 'Rating went up': t => t.clarity.all ? `${t.clarity.up} of ${t.clarity.all}` : '–', 'Action helped': t => share(t.action), 'Naming helped': t => share(t.later)
        });
        document.querySelectorAll('#ranges .chip').forEach(c => c.setAttribute('aria-pressed', String(Number(c.dataset.days) === days)));
    }

    async function open() {
        const Account = root.MoodLensAccount;
        const user = Account.enabled && await Account.start();
        data = user && await Account.siteNumbers();
        if (!data) {
            $('status').textContent = user ? 'This page is only for the person who runs MoodLens.' : 'Sign in first. Then choose “See MoodLens’s numbers” on your Account page.';
            $('toSignIn').hidden = Boolean(user);
            return;
        }
        $('resume').textContent = resumeLine(addUp(data.days));
        $('status').textContent = 'How many people use MoodLens, and whether it helps them. Only you can see this page.';
        $('numbers').hidden = false;
        show(0);
    }

    $('ranges').addEventListener('click', (event) => {
        const chip = event.target.closest('.chip');
        if (chip) show(Number(chip.dataset.days));
    });
    open().catch(error => {
        console.error(error);
        $('status').textContent = 'Couldn’t load the numbers. Check your connection and try again.';
    });
})(typeof window !== 'undefined' ? window : globalThis);
