const test = require('node:test');
const assert = require('node:assert');
const { pickLesson, score, wellbeingDue, LOW_SCORE } = require('../../public/static/js/insights.js');

const NOW = Date.parse('2026-12-20T12:00:00Z');
const ago = (days, extra) => ({ timestamp: new Date(NOW - days * 864e5).toISOString(), emotion: 'anxious', ...extra });
const near = (...words) => ({ card: { near: words.map(word => ({ word, difference: `not ${word}` })) } });
const WORDS = { anxious: near('dread', 'on edge'), dread: near('anxious'), 'on edge': near('anxious'), swamped: {} };

test('the lesson pairs this week’s most used word with the close word used least', () => {
    const lesson = pickLesson(WORDS, [
        ago(20, { chosen_word: 'dread' }), ago(3, { chosen_word: 'anxious' }), ago(1, { chosen_word: 'anxious' }), ago(2, { chosen_word: 'dread' })
    ], NOW);
    assert.strictEqual(lesson.focus, 'anxious');
    assert.strictEqual(lesson.other, 'on edge');
    assert.strictEqual(lesson.times, 2);
    assert.ok(lesson.days[0].timestamp > lesson.days[1].timestamp);
});

test('no lesson from old, uncarded or typed words', () => {
    assert.strictEqual(pickLesson(WORDS, [
        ago(9, { chosen_word: 'anxious' }), ago(1, { chosen_word: 'swamped' }), ago(1, { chosen_word: 'anxious', own_word: true })
    ], NOW), null);
});

test('WHO-5 runs from 0 to 100, with 28 as the low mark', () => {
    assert.strictEqual(score([5, 5, 5, 5, 5]), 100);
    assert.strictEqual(score([2, 1, 1, 2, 1]), LOW_SCORE);
});

test('the wellbeing check is due in weeks 1, 3 and 6, once each', () => {
    const since = (days) => [ago(days)];
    assert.strictEqual(wellbeingDue([], [], NOW), null);
    assert.strictEqual(wellbeingDue(since(5), [], NOW), null);
    assert.strictEqual(wellbeingDue(since(8), [], NOW), 1);
    assert.strictEqual(wellbeingDue(since(15), [{ week: 1 }], NOW), null);
    assert.strictEqual(wellbeingDue(since(22), [{ week: 1 }], NOW), 3);
    assert.strictEqual(wellbeingDue(since(60), [{ week: 6 }], NOW), null);
});
