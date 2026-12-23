const test = require('node:test');
const assert = require('node:assert');
const { addUp, groups, resumeLine } = require('../../public/static/js/numbers.js');

const rows = (totals) => Object.entries(totals).map(([step, total]) => ({ day: '2026-12-23', step, total }));
const CLEARER = 'Is this a clearer word than you’d have come up with on your own?';
const row = (t, name) => groups(t, 0).flatMap(([, , figures]) => figures).find(([label]) => label === name);
const figure = (t, name) => row(t, name)[1];

test('steps add up across days', () => {
    const t = addUp([...rows({ started: 10, finished: 6, later_yes: 2, helped_yes: 3 }), ...rows({ started: 10, finished: 9, named: 5, later_little: 1, later_no: 1 })]);
    assert.match(row(t, '2. Finished')[2], /75% of check-ins started/);
    assert.strictEqual(figure(t, 'Check-ins finished'), 20);
    assert.strictEqual(figure(t, 'Did naming it help?'), '75%');
    // The earlier question stays visible, and out of the new one.
    assert.strictEqual(figure(t, 'Old question: Did naming it help?'), '100%');
    assert.strictEqual(figure(t, CLEARER), '–');
});

test('only yes counts as a clearer word', () => {
    const t = addUp(rows({ clearer_yes: 3, clearer_same: 5, clearer_no: 2, fit_yes: 4 }));
    assert.strictEqual(figure(t, CLEARER), '30%');
    assert.strictEqual(figure(t, 'Old question: Does this word fit how you feel?'), '100%');
});

test('no data shows dashes, not made-up percentages', () => {
    assert.strictEqual(figure(addUp([]), CLEARER), '–');
    assert.strictEqual(figure(addUp([]), 'Did naming it help?'), '–');
});

test('the resume line leaves out anything with too few behind it', () => {
    assert.match(resumeLine(addUp(rows({ first_check_in: 3 }))), /Not enough people/);
    const line = resumeLine(addUp(rows({ first_check_in: 40, started: 60, finished: 45, later_yes: 5, helped_yes: 30, clearer_yes: 15, clearer_same: 5, clearer_no: 5, fit_yes: 30 })));
    assert.match(line, /40 people completed 45 emotional check-ins; 75% of guided/);
    assert.match(line, /60% of 25 answers said MoodLens led to a clearer word/);
    assert.doesNotMatch(line, /helped/);
});

test('every counted step shows up on the page', () => {
    const sql = require('node:fs').readFileSync(`${__dirname}/../../supabase/moodlens.sql`, 'utf8');
    const steps = sql.match(/step_name not in \(([\s\S]*?)\) then/)[1].match(/'\w+'/g).map(s => s.slice(1, -1));
    const empty = JSON.stringify(groups(addUp([]), 0));
    steps.forEach(step => assert.notStrictEqual(JSON.stringify(groups(addUp(rows({ [step]: 3 })), 0)), empty, step));
});
