const test = require('node:test');
const assert = require('node:assert');
const { addUp, resumeLine, GUIDED, NAMING } = require('../../public/static/js/numbers.js');

const on = (day, totals) => Object.entries(totals).map(([step, total]) => ({ day, step, total }));
const sum = (lines) => lines.reduce((all, [, times]) => all + times, 0);

// The real totals from December 22 to 31, 2026.
const REAL = [
    ...on('2026-12-22', { started: 2, finished: 2, locked_in: 1, first_check_in: 2 }),
    ...on('2026-12-23', { started: 14, finished: 10, locked_in: 4, named: 1, first_check_in: 11, clarity_3_1: 1, clarity_3_4: 1, clarity_4_4: 1 }),
    ...on('2026-12-24', { started: 2 }),
    ...on('2026-12-26', { started: 1, finished: 1, first_check_in: 1 }),
    ...on('2026-12-27', { started: 1 }),
    ...on('2026-12-31', { new_name: 1, new_person: 1 })
];

test('completed means a word was locked in, and every other check-in started is in one line of the stops', () => {
    const t = addUp(REAL);
    assert.deepStrictEqual([t.started, t.completed, t.noFinish], [22, 6, 16]);
    assert.strictEqual(sum(t.stops), t.noFinish);
    assert.deepStrictEqual(t.stops.map(([, times]) => times), [7, 8, 1]);
    assert.deepStrictEqual(t.clarity, { up: 1, same: 1, down: 1, all: 3 });
});

test('the days add up to the total', () => {
    const all = addUp(REAL);
    const days = [...new Set(REAL.map(r => r.day))].map(day => addUp(REAL.filter(r => r.day === day)));
    ['started', 'completed', 'noFinish', 'cameBack'].forEach(name => assert.strictEqual(days.reduce((n, d) => n + d[name], 0), all[name], name));
});

test('since December 29 a check-in is counted by its steps, not twice', () => {
    const t = addUp(on('2027-01-02', {
        visit: 12, started: 8, finished: 5, locked_in: 3, named: 1, new_person: 7, first_check_in: 4, back_person: 1, returned: 1,
        new_start: 7, back_start: 2, new_q1: 6, back_q1: 2, new_q2: 6, back_q2: 2, new_q3: 6, back_q3: 2, new_q4: 5, back_q4: 2,
        new_write: 5, back_write: 2, new_voice: 4, back_voice: 2, new_face: 4, back_face: 2, new_wait: 4, back_wait: 2,
        new_words: 4, back_words: 2, new_tap: 3, back_tap: 1, new_lock: 2, back_lock: 1, new_name: 2, new_about: 1, new_named: 1
    }));
    assert.deepStrictEqual([t.visits, t.noStart, t.started, t.completed, t.noFinish], [12, 1, 11, 4, 7]);
    assert.strictEqual(sum(t.stops), t.noFinish);
    assert.strictEqual(t.cameBack, 1);
});

test('visits are only compared with check-ins from days that counted visits', () => {
    const t = addUp([...REAL, ...on('2027-01-01', { visit: 3, new_start: 1 }), ...on('2027-01-02', { visit: 5, new_start: 2 })]);
    assert.strictEqual(t.visits, 5);
    assert.strictEqual(t.noStart, 3);
    assert.strictEqual(addUp(REAL).noStart, 0);
});

test('the resume line waits for enough check-ins', () => {
    assert.match(resumeLine(addUp(REAL)), /Not enough.*So far: 6/);
    const line = resumeLine(addUp(on('2026-12-23', { started: 60, finished: 50, locked_in: 45, clarity_2_4: 15, clarity_3_3: 10 })));
    assert.match(line, /people completed 45 emotional check-ins, 75% of those started; in 60% of 25 rated check-ins/);
    assert.doesNotMatch(resumeLine(addUp(on('2026-12-23', { started: 60, locked_in: 45, clarity_2_4: 15 }))), /rated/);
});

const read = (file) => require('node:fs').readFileSync(`${__dirname}/../../${file}`, 'utf8');
const sql = read('supabase/moodlens.sql');

test('the site, the database and the page agree on every step', () => {
    const allowed = new RegExp(sql.match(/step_name !~ '([^']+)'/)[1]);
    const list = (name) => read('public/static/js/settings.js').match(new RegExp(`const ${name} = (\\[.*?\\])`))[1].match(/\w+/g);
    assert.deepStrictEqual(list('GUIDED'), GUIDED.map(([step]) => step));
    assert.deepStrictEqual(list('NAMING'), NAMING.map(([step]) => step));
    [...GUIDED, ...NAMING].forEach(([step]) => ['new', 'back'].forEach(who => assert.match(`${who}_${step}`, allowed)));
    const reasons = read('public/static/js/ask.js').match(/const STUCK = \[([\s\S]*?)\];/)[1].match(/', '(\w+)'/g).map(m => m.slice(4, -1));
    assert.strictEqual(reasons.length, 5);
    reasons.forEach(reason => {
        assert.match(`stuck_${reason}`, allowed);
        assert.strictEqual(sum(addUp(on('2027-01-02', { [`stuck_${reason}`]: 1 })).stuck), 1);
    });
    const tabs = read('public/static/js/settings.js').match(/const TABS = \{(.*)\}/)[1].match(/'(\w+)'/g).map(t => t.slice(1, -1));
    assert.strictEqual(tabs.length, 3);
    tabs.forEach(tab => {
        assert.match(`visit_${tab}`, allowed);
        assert.strictEqual(sum(addUp(on('2027-01-02', { [`visit_${tab}`]: 1 })).opened), 1);
    });
    ['visit', 'new_person', 'back_person', 'words_more', 'clarity_2_4'].forEach(step => assert.match(step, allowed));
    ['new_mood', 'old_start', 'stuck_', 'xnew_start', 'new_start ', 'visit_', 'visit_account'].forEach(step => assert.doesNotMatch(step, allowed));
});

test('every step counted before December 29 still shows up on the page', () => {
    const steps = sql.match(/step_name not in \(([\s\S]*?)\) then/)[1].match(/'\w+'/g).map(s => s.slice(1, -1));
    const page = (rows) => JSON.stringify(addUp(rows));
    // Two earlier questions nobody answered are left off the page.
    steps.filter(step => !/^(fit|helped)_/.test(step)).forEach(step => assert.notStrictEqual(page(on('2026-12-23', { [step]: 3 })), page([]), step));
});
