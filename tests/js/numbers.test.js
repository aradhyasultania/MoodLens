const test = require('node:test');
const assert = require('node:assert');
const { addUp, figures, resumeLine } = require('../../public/static/js/numbers.js');

const rows = (totals) => Object.entries(totals).map(([step, total]) => ({ day: '2026-12-23', step, total }));
const figure = (t, name) => figures(t).find(([label]) => label === name)[1];

test('steps add up across days', () => {
    const t = addUp([...rows({ started: 10, finished: 6, helped_yes: 2 }), ...rows({ started: 10, finished: 9, named: 5, helped_little: 1, helped_no: 1 })]);
    assert.strictEqual(figure(t, 'Completion rate'), '75%');
    assert.strictEqual(figure(t, 'Check-ins finished'), 20);
    assert.strictEqual(figure(t, 'Said naming it helped'), '75%');
});

test('no data shows dashes, not made-up percentages', () => {
    assert.strictEqual(figure(addUp([]), 'Completion rate'), '–');
    assert.strictEqual(figure(addUp([]), 'Said naming it helped'), '–');
});

test('the resume line leaves out anything with too few behind it', () => {
    assert.match(resumeLine(addUp(rows({ first_check_in: 3 }))), /Too early/);
    const line = resumeLine(addUp(rows({ first_check_in: 40, started: 60, finished: 45, helped_yes: 5 })));
    assert.match(line, /40 people completed 45 emotional check-ins; 75% of guided/);
    assert.doesNotMatch(line, /helped/);
});
