// The owner's private page of site totals. The database decides who may read them.

(function (root) {
    const ENOUGH = 20; // fewer answers than this is too few for a percentage to mean much

    const percent = (part, whole) => whole ? `${Math.round(part / whole * 100)}%` : '–';

    // Add up each step over rows of { day, step, total }.
    function addUp(rows) {
        const sum = {};
        rows.forEach(({ step, total }) => { sum[step] = (sum[step] || 0) + total; });
        const n = (step) => sum[step] || 0;
        const answers = (question) => {
            const [yes, partly, no] = ['yes', 'little', 'no'].map(answer => n(`${question}_${answer}`));
            return { yes, partly, no, good: yes + partly, all: yes + partly + no };
        };
        return {
            people: n('first_check_in'), returned: n('returned'), cameBack: n('came_back'),
            started: n('started'), finished: n('finished'), lockedIn: n('locked_in'), named: n('named'),
            checkIns: n('finished') + n('named'),
            clearer: { yes: n('clearer_yes'), same: n('clearer_same'), no: n('clearer_no'), good: n('clearer_yes'), all: n('clearer_yes') + n('clearer_same') + n('clearer_no') },
            action: answers('action'), later: answers('later'),
            // "Did naming it help?" right after locking in, before December 23, 2026.
            old: answers('helped'),
            // "Does this word fit how you feel?", for part of December 23, 2026.
            fit: answers('fit')
        };
    }

    // The figures in the order they answer: who came, how far they got, did it help.
    function groups(t, accounts) {
        const question = (text, answers, when, partly = 'a little') => [text, percent(answers.good, answers.all),
            `${answers.all ? `${answers.yes} yes, ${answers.partly} ${partly}, ${answers.no} not really.` : 'No answers yet.'} ${when}`];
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
            ['Is it helping?', 'For the first question, the percentage counts only “Yes”. For the others, it also counts “A little” or “Mostly”. People can skip these questions.', [
                ['Is this a clearer word than you’d have come up with on your own?', percent(t.clearer.good, t.clearer.all),
                    `${t.clearer.all ? `${t.clearer.yes} yes, ${t.clearer.same} about the same, ${t.clearer.no} no.` : 'No answers yet.'} Asked right after someone locks in a word MoodLens suggested.`],
                question('Did the action help?', t.action, 'Asked after someone tries a suggested action.'),
                question('Did naming it help?', t.later, 'Asked about their last word, the next time they visit.'),
                question('Old question: Did naming it help?', t.old, 'Asked right after locking in, until December 23, 2026. Kept apart from the new answers.'),
                question('Old question: Does this word fit how you feel?', t.fit, 'Asked right after locking in, for part of December 23, 2026.', 'mostly')
            ]]
        ];
    }

    // One line that is true as written, or why it's too early for one.
    function resumeLine(t) {
        if (t.people < ENOUGH) return `Not enough people to quote yet. A line you can copy shows up here at ${ENOUGH} people, and you have ${t.people}.`;
        const parts = [`${t.people} people completed ${t.checkIns} emotional check-ins`];
        if (t.started >= ENOUGH) parts.push(`${percent(t.finished, t.started)} of guided check-ins were finished`);
        if (t.clearer.all >= ENOUGH) parts.push(`${percent(t.clearer.good, t.clearer.all)} of ${t.clearer.all} answers said MoodLens led to a clearer word than they’d have found alone`);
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

        const byDay = [...new Set(rows.map(r => r.day))].map(day => [dayName(day), addUp(rows.filter(r => r.day === day))]);
        fill($('days'), byDay, {
            'New people': t => t.people, 'Started': t => t.started, 'Finished': t => t.finished, 'Locked in a word': t => t.lockedIn,
            '“I have a word”': t => t.named, 'Came back': t => t.returned, 'After a week': t => t.cameBack
        });
        fill($('dayAnswers'), byDay, {
            'Clearer word': t => share(t.clearer), 'Action helped': t => share(t.action), 'Naming helped': t => share(t.later), 'Old: naming helped': t => share(t.old), 'Old: word fits': t => share(t.fit)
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
