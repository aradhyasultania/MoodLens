// The owner's private page of site totals. The database decides who may read them.

(function (root) {
    const ENOUGH = 20; // fewer answers than this is too few for a percentage to mean much

    // The first day that counts people when they start, and every step they reach.
    // Before it, only finishing was counted.
    const DETAILED = '2026-12-29';

    // The steps of each kind of check-in, in order. The names match settings.js.
    const GUIDED = [
        ['start', 'Pressed “Start a check-in”'], ['q1', 'Question 1: how they feel'], ['q2', 'Question 2: energy'],
        ['q3', 'Question 3: what’s on their mind'], ['q4', 'Question 4: which sounds like them'], ['write', 'Writing'],
        ['voice', 'Voice (optional)'], ['face', 'Face (optional)'], ['wait', 'Waiting for their words'],
        ['words', 'Saw the words'], ['tap', 'Tapped a word'], ['lock', 'Locked in a word']
    ];
    const NAMING = [['name', 'Opened “I have a word”'], ['about', 'Chose a word'], ['named', 'Locked it in']];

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
        // `since` is left out for steps that only matter before that day.
        const byDate = (before, since) => rows.reduce((all, { day, step, total }) => all + (step === (day < DETAILED ? before : since) ? total : 0), 0);
        // How many check-ins reached each step, and stopped there.
        const path = (steps) => steps.map(([step, label], i) => {
            const next = steps[i + 1];
            const at = (who) => n(`${who}_${step}`);
            const left = (who) => next ? Math.max(0, at(who) - n(`${who}_${next[0]}`)) : 0;
            return { label, last: !next, first: { at: at('new'), left: left('new') }, later: { at: at('back'), left: left('back') },
                all: { at: at('new') + at('back'), left: left('new') + left('back') } };
        });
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
            guided: path(GUIDED), naming: path(NAMING),
            stuck: { fit: n('stuck_fit'), unsure: n('stuck_unsure'), meaning: n('stuck_meaning'), many: n('stuck_many'), skip: n('stuck_skip') },
            allWords: n('words_more'),
            newPeople: byDate('first_check_in', 'new_person'), returned: byDate('returned', 'back_person'),
            // Before each step was counted, only the start and the end were.
            earlier: { started: byDate('started'), finished: byDate('finished'), lockedIn: byDate('locked_in') },
            clarity, people: n('first_check_in'), cameBack: n('came_back'),
            started: n('started'), finished: n('finished'), lockedIn: n('locked_in'), named: n('named'),
            checkIns: n('finished') + n('named'),
            // Asked for part of December 23, 2026, before the ratings.
            clearer: { yes: n('clearer_yes'), same: n('clearer_same'), no: n('clearer_no'), good: n('clearer_yes'), all: n('clearer_yes') + n('clearer_same') + n('clearer_no') },
            action: answers('action'), later: answers('later'),
            ai: { shown: n('ai_shown'), picked: n('ai_picked'), namedShown: n('ai_named_shown'), namedPicked: n('ai_named_picked') }
        };
    }

    // The rest of the figures, kept under “More details”.
    function groups(t, accounts) {
        const question = (text, answers, when) => [text, percent(answers.good, answers.all),
            `${answers.all ? `${answers.yes} yes, ${answers.partly} a little, ${answers.no} not really.` : 'No answers yet.'} ${when}`];
        return [
            ['Who is using MoodLens', 'With or without an account. Before December 29, 2026, “New people” and “Came back” only counted people who finished a check-in.', [
                ['New people', t.newPeople, 'Started their first check-in, even if they didn’t finish it.'],
                ['Check-ins finished', t.checkIns, `${t.finished} by answering the questions, ${t.named} through “I have a word”.`],
                ['Came back', t.returned, 'Started another check-in an hour or more after their first. Each person counts once.'],
                ['Came back after a week', t.cameBack, 'Finished a check-in 7 or more days after their first. Each person counts once.'],
                ['Accounts', accounts, 'Signed up, not counting you. This one is always all time.']
            ]],
            ['Do people know their feelings better?', 'After locking in a word, people rate how well they knew what they were feeling, from 1 (no idea) to 5 (exactly). They can skip it.', [
                ['Before the check-in', average(t.clarity.before, t.clarity.all), 'The average rating, out of 5.'],
                ['Now', average(t.clarity.now, t.clarity.all), 'The average right after, out of 5.'],
                ['Change', change(t.clarity), `Now minus before. ${t.clarity.up} went up, ${t.clarity.same} stayed the same, ${t.clarity.down} went down.`]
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

    // Four signs that MoodLens is doing its job: [sign, how many, out of how many, target %, what it counts].
    // The targets are starting guesses.
    const signs = (t) => [
        ['They get through it', t.finished, t.started, 75, 'Check-ins started that reached the words.'],
        ['They find a word that fits', t.lockedIn, t.finished, 70, 'Check-ins that reached the words and locked one in.'],
        ['They can name it more clearly', t.clarity.up, t.clarity.all, 60, 'Rated check-ins where people knew their feeling better at the end.'],
        ['They come back', t.returned, t.newPeople, 0, 'People who started again an hour or more after their first check-in.']
    ];

    function verdict(part, whole, target) {
        if (!whole) return 'Nothing counted yet.';
        if (whole < ENOUGH) return `Too early to tell: ${whole} so far, wait for ${ENOUGH}.`;
        const share = percent(part, whole);
        if (!target) return `${share}. No target yet.`;
        return `${share}. ${part / whole * 100 >= target ? 'On target' : 'Below target'} (${target}%).`;
    }

    // Where the most check-ins stop.
    function biggestDrop(path) {
        const worst = path.reduce((a, b) => b.all.left > a.all.left || (b.all.left === a.all.left && b.all.at < a.all.at) ? b : a);
        if (!path[0].all.at) return 'No check-ins counted step by step for these dates yet.';
        if (!worst.all.left) return 'Nobody has stopped partway.';
        return `Biggest drop: ${worst.label}. ${worst.all.left} of the ${worst.all.at} who got there went no further.`;
    }

    // Why people who see the words don’t lock one in: what they did, then what they said.
    function whyNoWord(t) {
        const [words, tap, lock] = ['words', 'tap', 'lock'].map(name => t.guided[GUIDED.findIndex(([id]) => id === name)].all);
        return {
            summary: words.at ? `${words.at} saw the words and ${lock.at} locked one in.` : 'No check-ins have reached the words since December 29, 2026, when we started counting each step.',
            did: [['Left without tapping a word', words.left], ['Tapped a word but didn’t lock it in', tap.left], ['Opened the full list of words', t.allWords]],
            said: [['None of the words fit', t.stuck.fit], ['Not sure how they feel', t.stuck.unsure], ['Didn’t know what some words mean', t.stuck.meaning],
                ['Too many words', t.stuck.many], ['Would rather not choose', t.stuck.skip]]
        };
    }

    // What the days before each step was counted can still say.
    const earlierStops = ({ started, finished }) => started
        ? `Before December 29, 2026, ${started - finished} of ${started} check-ins stopped before the words. Those days didn’t count which step, so that can’t be recovered.` : '';
    const earlierWords = ({ finished, lockedIn }) => finished
        ? `Before December 29, 2026, ${lockedIn} of ${finished} check-ins that reached the words locked one in. Choosing a word was optional until December 23, and nobody was asked why they left.` : '';

    // One line that is true as written, or why it's too early for one.
    function resumeLine(t) {
        if (t.people < ENOUGH) return `Not enough people to quote yet. A line you can copy shows up here once ${ENOUGH} people have finished a check-in, and ${t.people} have.`;
        const parts = [`${t.people} people completed ${t.checkIns} emotional check-ins`];
        if (t.started >= ENOUGH) parts.push(`${percent(t.finished, t.started)} of guided check-ins were finished`);
        if (t.clarity.all >= ENOUGH) parts.push(`people reported that how well they knew what they were feeling went from an average of ${average(t.clarity.before, t.clarity.all)} to ${average(t.clarity.now, t.clarity.all)} out of 5 across ${t.clarity.all} rated check-ins, and rose in ${percent(t.clarity.up, t.clarity.all)} of them`);
        if (t.action.all >= ENOUGH) parts.push(`${percent(t.action.good, t.action.all)} of ${t.action.all} answers said a suggested action helped at least a little`);
        if (t.later.all >= ENOUGH) parts.push(`${percent(t.later.good, t.later.all)} of ${t.later.all} answers on a later visit said naming the feeling had helped at least a little`);
        return `Built and launched MoodLens: ${parts.join('; ')}.`;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { addUp, groups, signs, verdict, whyNoWord, earlierStops, earlierWords, resumeLine, biggestDrop, GUIDED, NAMING };
        return;
    }

    const $ = (id) => document.getElementById(id);
    const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    const share = ({ good, all }) => all ? `${good} of ${all}` : '–';
    const dayName = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    function fill(table, first, lines, columns) {
        const row = (tag, cells) => {
            const tr = document.createElement('tr');
            tr.append(...cells.map(cell => make(tag, cell)));
            return tr;
        };
        table.replaceChildren(row('th', [first, ...Object.keys(columns)]),
            ...lines.map(([name, t]) => row('td', [name, ...Object.values(columns).map(value => value(t))])));
    }

    let data = null;

    // The database's days are New York days.
    const daysAgo = (days) => new Date(Date.now() - (days - 1) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

    // `from` is the first day to show, or empty for all of them.
    function show(from) {
        const rows = data.days.filter(r => r.day >= from);
        const totals = addUp(rows);
        const boxes = (figures) => figures.map(([name, value, ...notes]) => {
            const box = document.createElement('div');
            box.append(make('dt', name), make('dd', value), ...notes.map(note => make('p', note)));
            return box;
        });
        $('signs').replaceChildren(...boxes(signs(totals).map(([name, part, whole, target, what]) =>
            [name, whole ? `${part} of ${whole}` : '–', verdict(part, whole, target), what])));

        // One row for each step, with a bar for how many got there.
        const most = totals.guided[0].all.at;
        $('steps').replaceChildren(...(most ? totals.guided : []).map(({ label, last, all }) => {
            const item = document.createElement('li');
            const bar = Object.assign(document.createElement('i'), { className: 'step-bar' });
            bar.style.width = `${all.at / most * 100}%`;
            item.append(make('b', label), make('span', last ? `${all.at} got here` : `${all.at} got here, ${all.left ? `${all.left} stopped` : 'none stopped'}`), bar);
            return item;
        }));
        $('earlierStops').textContent = earlierStops(totals.earlier);

        const why = whyNoWord(totals);
        $('whySummary').textContent = why.summary;
        $('whyTables').hidden = ![...why.did, ...why.said].some(([, n]) => n);
        const counts = (table, title, lines) => fill($(table), title, lines, { 'Check-ins': n => n });
        counts('whyDid', 'What they did', why.did);
        counts('whySaid', 'What they said', why.said);
        $('earlierWords').textContent = earlierWords(totals.earlier);

        $('figures').replaceChildren(...groups(totals, data.accounts).flatMap(([title, about, figures]) => {
            const list = document.createElement('dl');
            list.className = 'figures';
            list.append(...boxes(figures));
            return [make('h3', title), make('p', about), list];
        }));

        const left = ({ at, left }, last) => last || !at ? '–' : `${left} of ${at}`;
        [['guided', 'Guided'], ['naming', 'Naming']].forEach(([kind, id]) => {
            $(`drop${id}`).textContent = biggestDrop(totals[kind]);
            fill($(`path${id}`), 'Step', totals[kind].map(s => [s.label, s]), {
                'Got here': s => s.all.at, 'Left here': s => s.last || !s.all.at ? '–' : `${s.all.left} (${percent(s.all.left, s.all.at)})`,
                'First visit, left here': s => left(s.first, s.last), 'Returning, left here': s => left(s.later, s.last)
            });
        });

        // The question each answer is to: see feedback in supabase/moodlens.sql.
        [['naming', 'noNaming'], ['change', 'noChange']].forEach(([kind, none]) => {
            const notes = data.feedback.filter(f => f.kind === kind && f.day >= from);
            $(kind).replaceChildren(...notes.map(({ day, message }) => {
                const item = document.createElement('li');
                item.append(make('p', message), Object.assign(make('p', dayName(day)), { className: 'small' }));
                return item;
            }));
            $(none).hidden = notes.length > 0;
        });

        const byDay = [...new Set(rows.map(r => r.day))].map(day => [dayName(day), addUp(rows.filter(r => r.day === day))]);
        fill($('days'), 'Day', byDay, {
            'New people': t => t.newPeople, 'Started': t => t.started, 'Finished': t => t.finished, 'Locked in a word': t => t.lockedIn,
            '“I have a word”': t => t.named, 'Came back': t => t.returned, 'After a week': t => t.cameBack
        });
        fill($('dayAnswers'), 'Day', byDay, {
            'Clarity before': t => average(t.clarity.before, t.clarity.all), 'Clarity now': t => average(t.clarity.now, t.clarity.all), 'Rating went up': t => t.clarity.all ? `${t.clarity.up} of ${t.clarity.all}` : '–', 'Action helped': t => share(t.action), 'Naming helped': t => share(t.later)
        });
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
        $('status').textContent = 'Is MoodLens doing its job, and where do people stop? Only you can see this page.';
        $('numbers').hidden = false;
        show('');
    }

    $('ranges').addEventListener('click', (event) => {
        const chip = event.target.closest('.chip');
        if (!chip) return;
        show(chip.dataset.days ? daysAgo(Number(chip.dataset.days)) : chip.dataset.from);
        document.querySelectorAll('#ranges .chip').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    });
    open().catch(error => {
        console.error(error);
        $('status').textContent = 'Couldn’t load the numbers. Check your connection and try again.';
    });
})(typeof window !== 'undefined' ? window : globalThis);
