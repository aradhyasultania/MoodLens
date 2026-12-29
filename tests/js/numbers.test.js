const test = require('node:test');
const assert = require('node:assert');
const { addUp, groups, signs, verdict, whyNoWord, earlierStops, earlierWords, resumeLine, biggestDrop, GUIDED, NAMING } = require('../../public/static/js/numbers.js');

const rows = (totals) => Object.entries(totals).map(([step, total]) => ({ day: '2026-12-23', step, total }));
const CLEARER = 'Earlier question: Is this a clearer word than you’d have come up with on your own?';
const row = (t, name) => groups(t, 0).flatMap(([, , figures]) => figures).find(([label]) => label === name);
const figure = (t, name) => row(t, name)[1];

test('steps add up across days', () => {
    const t = addUp([...rows({ started: 10, finished: 6, later_yes: 2, helped_yes: 3 }), ...rows({ started: 10, finished: 9, named: 5, later_little: 1, later_no: 1 })]);
    assert.deepStrictEqual(signs(t)[0].slice(1, 3), [15, 20]);
    assert.strictEqual(figure(t, 'Check-ins finished'), 20);
    assert.strictEqual(figure(t, 'Did naming it help?'), '75%');
});

test('clarity ratings give the averages, the change, and who went up, stayed or went down', () => {
    const t = addUp(rows({ clarity_2_4: 3, clarity_3_3: 1, clarity_5_4: 1 }));
    assert.strictEqual(figure(t, 'Before the check-in'), '2.8');
    assert.strictEqual(figure(t, 'Now'), '3.8');
    assert.strictEqual(figure(t, 'Change'), '+1.0');
    assert.deepStrictEqual(signs(t)[2].slice(1, 3), [3, 5]);
    assert.match(row(t, 'Change')[2], /3 went up, 1 stayed the same, 1 went down/);
    assert.strictEqual(figure(addUp(rows({ clarity_5_3: 2 })), 'Change'), '−2.0');
    assert.strictEqual(figure(addUp(rows({ clarity_3_3: 2 })), 'Change'), '0.0');
});

test('the earlier question shows only if someone answered it', () => {
    assert.strictEqual(row(addUp([]), CLEARER), undefined);
    assert.strictEqual(figure(addUp(rows({ clearer_yes: 3, clearer_same: 5, clearer_no: 2 })), CLEARER), '30%');
});

test('AI words picked are a share of the check-ins that showed them', () => {
    const t = addUp(rows({ ai_shown: 8, ai_picked: 2, ai_named_shown: 5, ai_named_picked: 1 }));
    assert.strictEqual(figure(t, 'Picked an AI word'), '25%');
    assert.match(row(t, 'Picked an AI word')[2], /^2 of 8 /);
    assert.strictEqual(figure(t, 'Switched to an AI word'), '20%');
});

test('no data shows dashes, not made-up percentages', () => {
    assert.strictEqual(figure(addUp([]), 'Now'), '–');
    assert.strictEqual(figure(addUp([]), 'Did naming it help?'), '–');
});

test('the resume line leaves out anything with too few behind it', () => {
    assert.match(resumeLine(addUp(rows({ first_check_in: 3 }))), /Not enough people/);
    const line = resumeLine(addUp(rows({ first_check_in: 40, started: 60, finished: 45, later_yes: 5, helped_yes: 30, clarity_2_4: 15, clarity_3_4: 10, fit_yes: 30 })));
    assert.match(line, /40 people completed 45 emotional check-ins; 75% of guided/);
    assert.match(line, /people reported .* went from an average of 2\.4 to 4\.0 out of 5 across 25 rated check-ins, and rose in 100% of them/);
    assert.doesNotMatch(line, /helped/);
});

test('people count as new when they start, and before December 29 when they finished', () => {
    const on = (day, totals) => rows(totals).map(r => ({ ...r, day }));
    const t = addUp([...on('2026-12-23', { first_check_in: 11, returned: 1 }), ...on('2026-12-29', { new_person: 5, first_check_in: 3, back_person: 2, returned: 1 })]);
    assert.strictEqual(figure(t, 'New people'), 16);
    assert.strictEqual(figure(t, 'Came back'), 3);
});

test('each step shows who got there and who left, for first and later visits', () => {
    const t = addUp(rows({ new_start: 9, new_q1: 7, back_start: 2, back_q1: 2, new_words: 4, new_tap: 1, new_lock: 1 }));
    assert.deepStrictEqual(t.guided[0].all, { at: 11, left: 2 });
    assert.deepStrictEqual(t.guided[0].first, { at: 9, left: 2 });
    assert.deepStrictEqual(t.guided[0].later, { at: 2, left: 0 });
    assert.deepStrictEqual(whyNoWord(t).did[0], ['Left without tapping a word', 3]);
    assert.strictEqual(whyNoWord(t).summary, '4 saw the words and 1 locked one in.');
    assert.match(biggestDrop(addUp(rows({ new_start: 5, new_q1: 4, new_q2: 1 })).guided), /Question 1.*3 of the 4/);
    assert.match(biggestDrop(addUp([]).guided), /No check-ins counted/);
});

test('the site, the database and the page agree on every step', () => {
    const read = (file) => require('node:fs').readFileSync(`${__dirname}/../../${file}`, 'utf8');
    const allowed = new RegExp(read('supabase/moodlens.sql').match(/step_name !~ '([^']+)'/)[1]);
    const list = (name) => read('public/static/js/settings.js').match(new RegExp(`const ${name} = (\\[.*?\\])`))[1].match(/\w+/g);
    assert.deepStrictEqual(list('GUIDED'), GUIDED.map(([step]) => step));
    assert.deepStrictEqual(list('NAMING'), NAMING.map(([step]) => step));
    [...GUIDED, ...NAMING].forEach(([step]) => ['new', 'back'].forEach(who => assert.match(`${who}_${step}`, allowed)));
    const reasons = read('public/static/js/ask.js').match(/const STUCK = \[([\s\S]*?)\];/)[1].match(/', '(\w+)'/g).map(m => m.slice(4, -1));
    assert.strictEqual(reasons.length, 5);
    reasons.forEach(reason => {
        assert.match(`stuck_${reason}`, allowed);
        assert.strictEqual(whyNoWord(addUp(rows({ [`stuck_${reason}`]: 1 }))).said.reduce((all, [, n]) => all + n, 0), 1);
    });
    ['new_person', 'back_person', 'words_more', 'clarity_2_4'].forEach(step => assert.match(step, allowed));
    ['new_mood', 'old_start', 'stuck_', 'xnew_start', 'new_start '].forEach(step => assert.doesNotMatch(step, allowed));
});

test('every counted step shows up on the page', () => {
    const sql = require('node:fs').readFileSync(`${__dirname}/../../supabase/moodlens.sql`, 'utf8');
    const steps = sql.match(/step_name not in \(([\s\S]*?)\) then/)[1].match(/'\w+'/g).map(s => s.slice(1, -1));
    const page = (t) => JSON.stringify([signs(t), whyNoWord(t), groups(t, 0)]);
    const empty = page(addUp([]));
    // Two earlier questions nobody answered are left off the page.
    steps.filter(step => !/^(fit|helped)_/.test(step)).forEach(step => assert.notStrictEqual(page(addUp(rows({ [step]: 3 }))), empty, step));
});

test('a sign gets a verdict only once enough check-ins are behind it', () => {
    assert.strictEqual(verdict(0, 0, 75), 'Nothing counted yet.');
    assert.strictEqual(verdict(19, 19, 75), 'Too early to tell: 19 so far, wait for 20.');
    assert.strictEqual(verdict(15, 20, 75), '75%. On target (75%).');
    assert.strictEqual(verdict(13, 20, 75), '65%. Below target (75%).');
    assert.strictEqual(verdict(2, 20, 0), '10%. No target yet.');
});

test('days before each step was counted are described, not mixed into the steps', () => {
    const t = addUp([...rows({ started: 20, finished: 13, locked_in: 5 }), { day: '2026-12-29', step: 'started', total: 4 }]);
    assert.match(earlierStops(t.earlier), /7 of 20 check-ins stopped before the words/);
    assert.match(earlierWords(t.earlier), /5 of 13 check-ins that reached the words/);
    assert.strictEqual(earlierStops(addUp([]).earlier), '');
});
