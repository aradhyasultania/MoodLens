const test = require('node:test');
const assert = require('node:assert');
const { addUp, groups, resumeLine } = require('../../public/static/js/numbers.js');

const rows = (totals) => Object.entries(totals).map(([step, total]) => ({ day: '2026-12-23', step, total }));
const CLEARER = 'Earlier question: Is this a clearer word than you’d have come up with on your own?';
const row = (t, name) => groups(t, 0).flatMap(([, , figures]) => figures).find(([label]) => label === name);
const figure = (t, name) => row(t, name)[1];

test('steps add up across days', () => {
    const t = addUp([...rows({ started: 10, finished: 6, later_yes: 2, helped_yes: 3 }), ...rows({ started: 10, finished: 9, named: 5, later_little: 1, later_no: 1 })]);
    assert.match(row(t, '2. Finished')[2], /75% of check-ins started/);
    assert.strictEqual(figure(t, 'Check-ins finished'), 20);
    assert.strictEqual(figure(t, 'Did naming it help?'), '75%');
});

test('clarity ratings give the averages, the change, and who went up, stayed or went down', () => {
    const t = addUp(rows({ clarity_2_4: 3, clarity_3_3: 1, clarity_5_4: 1 }));
    assert.strictEqual(figure(t, 'Before the check-in'), '2.8');
    assert.strictEqual(figure(t, 'Now'), '3.8');
    assert.strictEqual(figure(t, 'Change'), '+1.0');
    assert.strictEqual(figure(t, 'Rating went up'), '3 of 5');
    assert.match(row(t, 'Rating went up')[2], /^60% of rated check-ins. 1 stayed the same, 1 went down/);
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

test('every counted step shows up on the page', () => {
    const sql = require('node:fs').readFileSync(`${__dirname}/../../supabase/moodlens.sql`, 'utf8');
    const steps = sql.match(/step_name not in \(([\s\S]*?)\) then/)[1].match(/'\w+'/g).map(s => s.slice(1, -1));
    const empty = JSON.stringify(groups(addUp([]), 0));
    // Two earlier questions nobody answered are left off the page.
    steps.filter(step => !/^(fit|helped)_/.test(step)).forEach(step => assert.notStrictEqual(JSON.stringify(groups(addUp(rows({ [step]: 3 })), 0)), empty, step));
});
