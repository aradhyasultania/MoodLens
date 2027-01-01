// The owner's private page of site totals. The database decides who may read them.

(function (root) {
    const ENOUGH = 20; // fewer than this is too few for a percentage to mean much

    // The first day that counts every step of a check-in.
    const DETAILED = '2026-12-29';

    // Where a check-in can stop, in order. The names match settings.js.
    const GUIDED = [
        ['start', 'At the sign-in or AI question'], ['q1', 'Question 1: how they feel'], ['q2', 'Question 2: energy'],
        ['q3', 'Question 3: what’s on their mind'], ['q4', 'Question 4: which sounds like them'], ['write', 'Writing'],
        ['voice', 'Voice'], ['face', 'Face'], ['wait', 'Waiting for their words'],
        ['words', 'Saw the words, didn’t tap one'], ['tap', 'Tapped a word, didn’t lock it in'], ['lock']
    ];
    const NAMING = [['name', '“I have a word”: opened it, didn’t choose a word'], ['about', '“I have a word”: chose one, didn’t lock it in'], ['named']];
    const STUCK = [['fit', 'None of the words fit'], ['unsure', 'Not sure how they feel'], ['meaning', 'Didn’t know what some words mean'],
        ['many', 'Too many words'], ['skip', 'Would rather not choose']];

    // The first day visits were counted, if they have been.
    const firstVisit = (rows) => rows.filter(r => r.step === 'visit').map(r => r.day).sort()[0];

    const percent = (part, whole) => `${Math.round(part / whole * 100)}%`;

    // Every figure on the page, from rows of { day, step, total }. Every check-in started is
    // either completed, which means a word was locked in, or in one line of `stops`.
    function addUp(rows) {
        const sum = (list) => {
            const all = {};
            list.forEach(({ step, total }) => { all[step] = (all[step] || 0) + total; });
            return (step) => all[step] || 0;
        };
        const n = sum(rows);
        const old = sum(rows.filter(r => r.day < DETAILED));
        const since = sum(rows.filter(r => r.day >= DETAILED));
        const counted = sum(rows.filter(r => r.day >= firstVisit(rows)));
        const at = (from, step) => from(`new_${step}`) + from(`back_${step}`);
        const stopped = (steps) => steps.slice(0, -1).map(([step, label], i) => [label, Math.max(0, at(since, step) - at(since, steps[i + 1][0]))]);

        const clarity = { up: 0, same: 0, down: 0, all: 0 };
        [1, 2, 3, 4, 5].forEach(before => [1, 2, 3, 4, 5].forEach(now => {
            const times = n(`clarity_${before}_${now}`);
            clarity[now > before ? 'up' : now < before ? 'down' : 'same'] += times;
            clarity.all += times;
        }));

        // “I have a word” only counted the end before every step was counted.
        const started = old('started') + old('named') + at(since, 'start') + at(since, 'name');
        const completed = old('locked_in') + old('named') + at(since, 'lock') + at(since, 'named');
        return {
            visits: n('visit'), started, completed, clarity,
            cameBack: old('returned') + since('back_person'),
            noStart: Math.max(0, n('visit') - at(counted, 'start') - at(counted, 'name')),
            noFinish: Math.max(0, started - completed),
            stops: [
                ['Before the words (until December 29, which question wasn’t recorded)', Math.max(0, old('started') - old('finished'))],
                ['Saw the words, didn’t lock one in (until December 29)', Math.max(0, old('finished') - old('locked_in'))],
                ...stopped(GUIDED), ...stopped(NAMING)
            ].filter(([, times]) => times),
            stuck: STUCK.map(([reason, label]) => [label, n(`stuck_${reason}`)]).filter(([, times]) => times),
            opened: [['Words', n('visit_words')], ['Patterns', n('visit_patterns')], ['Wellbeing tools', n('visit_tools')]],
            other: [
                ['People who tried a check-in', old('first_check_in') + since('new_person')],
                ['People who came back after a week or more', n('came_back')],
                ['Opened the full list of words', n('words_more')],
                ...[['action', 'Did the action help?'], ['later', 'Did naming it help?']].map(([question, label]) =>
                    [label, `${n(`${question}_yes`)} yes, ${n(`${question}_little`)} a little, ${n(`${question}_no`)} no`]),
                ['Picked one of the AI’s words', `${n('ai_picked') + n('ai_named_picked')} of ${n('ai_shown') + n('ai_named_shown')} shown`],
                // Asked for part of December 23, 2026, so only there if someone answered.
                ...(n('clearer_yes') + n('clearer_same') + n('clearer_no')
                    ? [['Earlier question: is this a clearer word?', `${n('clearer_yes')} yes, ${n('clearer_same')} the same, ${n('clearer_no')} no`]] : [])
            ]
        };
    }

    // One line that is true as written, or why it's too early for one.
    function resumeLine(t) {
        if (t.completed < ENOUGH) return `Not enough to quote yet. A line you can copy shows up here at ${ENOUGH} completed check-ins, and there are ${t.completed}.`;
        const parts = [`people completed ${t.completed} emotional check-ins, ${percent(t.completed, t.started)} of those started`];
        if (t.clarity.all >= ENOUGH) parts.push(`in ${percent(t.clarity.up, t.clarity.all)} of ${t.clarity.all} rated check-ins, people knew what they were feeling better afterward`);
        return `Built and launched MoodLens: ${parts.join('; ')}.`;
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { addUp, resumeLine, GUIDED, NAMING };
        return;
    }

    const $ = (id) => document.getElementById(id);
    const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    const dayName = (day) => new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const row = (tag, cells) => {
        const tr = document.createElement('tr');
        tr.append(...cells.map(cell => make(tag, cell)));
        return tr;
    };
    const fill = (table, lines) => $(table).replaceChildren(...lines.map(line => row('td', line)));

    let data = null;

    // The database's days are New York days.
    const daysAgo = (days) => new Date(Date.now() - (days - 1) * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

    // `from` is the first day to show, or empty for all of them.
    function show(from) {
        const rows = data.days.filter(r => r.day >= from);
        const t = addUp(rows);
        const first = firstVisit(data.days);
        const since = first && from < first ? ` since ${dayName(first)}` : '';
        const visits = (value) => first ? value : '–';
        const boxes = (id, figures) => $(id).replaceChildren(...figures.map(([name, value, note]) => {
            const box = document.createElement('div');
            box.append(make('dt', name), make('dd', value), make('p', note));
            return box;
        }));
        const { up, same, down, all } = t.clarity;
        boxes('path', [
            [`Visited${since}`, visits(t.visits), first ? 'Trips to the site.' : 'Not counted yet.'],
            ['Started a check-in', t.started, 'With the questions or “I have a word”.'],
            ['Completed it', t.completed, 'Locked in a word, the last step.'],
            ['Felt clearer after', all ? `${up} of ${all}` : '–', all ? `Of those who rated it. ${same} stayed the same, ${down} went down.` : 'Nobody has rated one yet.'],
            ['Came back', t.cameBack, 'People who started another check-in an hour or more later.']
        ]);
        boxes('gaps', [
            [`Visited${since}, didn’t start`, visits(t.noStart), first ? 'Visits with no check-in.' : 'Not counted yet.'],
            ['Started, didn’t finish', t.noFinish, 'Left before locking in a word.']
        ]);
        $('stopsBox').hidden = !t.stops.length;
        fill('stops', t.stops);
        $('optional').hidden = from > '2026-12-22';
        $('stuckBox').hidden = !t.stuck.length;
        fill('stuck', t.stuck);
        fill('opened', t.opened.map(([tab, times]) => [tab, visits(times)]));
        $('openedSince').textContent = first ? `How many visits opened each tab${since}.` : 'Not counted yet.';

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

        $('days').replaceChildren(row('th', ['Day', 'Visited', 'Started', 'Completed', 'Felt clearer', 'Came back']),
            ...[...new Set(rows.map(r => r.day))].map(day => {
                const d = addUp(rows.filter(r => r.day === day));
                return row('td', [dayName(day), first && day >= first ? d.visits : '–', d.started, d.completed, d.clarity.all ? `${d.clarity.up} of ${d.clarity.all}` : '–', d.cameBack]);
            }));
        fill('other', [...t.other, ['Accounts, all time', data.accounts]]);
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
        $('status').textContent = 'How far people get, without your own visits. Only you can see this page.';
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
