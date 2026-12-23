const test = require('node:test');
const assert = require('node:assert');
const { create, mergeHistory, wordCounts, usualWord, milestones, helpfulActions, HISTORY_KEY, VOICE_KEY } = require('../../public/static/js/store.js');

function memory() {
    const map = new Map();
    return {
        map,
        get length() { return map.size; },
        key: (i) => [...map.keys()][i],
        getItem: (k) => map.has(k) ? map.get(k) : null,
        setItem: (k, v) => map.set(k, String(v)),
        removeItem: (k) => map.delete(k)
    };
}
const rec = (timestamp, extra) => ({ timestamp, date: timestamp.slice(0, 10), emotion: 'sad', ...extra });
const MAYA = { id: 'maya', name: 'Maya', email: 'maya@example.com' };
const save = (store, list) => store.setItem(HISTORY_KEY, JSON.stringify(list));

test('without an account it is plain localStorage and nothing waits to be sent', () => {
    const storage = memory();
    const store = create(storage);
    save(store, [rec('2026-12-01T10:00:00')]);
    assert.strictEqual(JSON.parse(storage.getItem(HISTORY_KEY)).length, 1);
    assert.deepStrictEqual(store.unsaved(), { check_ins: [], items: [] });
});

test('account history is separate from this browser and leaves with the account', () => {
    const storage = memory();
    const store = create(storage);
    save(store, [rec('2026-12-01T10:00:00')]);
    store.setAccount(MAYA);
    assert.deepStrictEqual(store.history(), []);
    save(store, [rec('2026-12-02T10:00:00')]);
    store.leaveAccount();
    assert.deepStrictEqual(store.history().map(r => r.timestamp), ['2026-12-01T10:00:00']);
    assert.ok(![...storage.map.keys()].some(k => k.includes('maya')));
});

test('writing and unknown fields are never sent', () => {
    const store = create(memory());
    store.setAccount(MAYA);
    save(store, [rec('2026-12-02T10:00:00', { note: 'secret', journaling_responses: { a: 'secret' }, chosen_word: 'lonely' })]);
    const sent = JSON.stringify(store.outgoing());
    assert.ok(!sent.includes('secret'));
    assert.ok(sent.includes('lonely'));
});

test('only changed records wait, and a change during saving still waits', () => {
    const store = create(memory());
    store.setAccount(MAYA);
    const a = rec('2026-12-02T10:00:00');
    const b = rec('2026-12-03T10:00:00');
    save(store, [a, b]);
    const sent = store.outgoing();
    save(store, [a, { ...b, chosen_word: 'lonely' }]);
    store.markSaved(sent);
    assert.deepStrictEqual(store.unsaved().check_ins, [b.timestamp]);
    store.markSaved(store.outgoing());
    assert.deepStrictEqual(store.unsaved().check_ins, []);
});

test('merging: the account wins, unsaved changes survive, deleted ones go', () => {
    const local = [rec('1', { chosen_word: 'old', note: 'mine' }), rec('2'), rec('3', { chosen_word: 'new' })];
    const saved = [rec('1', { chosen_word: 'lonely' }), rec('3'), rec('4')];
    const merged = mergeHistory(saved, local, ['3']);
    assert.deepStrictEqual(merged.map(r => [r.timestamp, r.chosen_word]), [['1', 'lonely'], ['3', 'new'], ['4', undefined]]);
    assert.strictEqual(merged[0].note, 'mine');
});

test('adding this browser\'s check-ins moves them and queues them', () => {
    const storage = memory();
    const store = create(storage);
    save(store, [rec('2026-12-01T10:00:00')]);
    store.setItem(VOICE_KEY, '[{"pitch_hz":200}]');
    store.setAccount(MAYA);
    save(store, [rec('2026-12-02T10:00:00')]);
    store.adoptDeviceHistory();
    assert.strictEqual(store.history().length, 2);
    assert.strictEqual(store.unsaved().check_ins.length, 2);
    assert.deepStrictEqual(store.unsaved().items, [VOICE_KEY]);
    assert.deepStrictEqual(store.deviceHistory(), []);
});

test('unsaved changes are kept when the sign-in ends unexpectedly', () => {
    const store = create(memory());
    store.setAccount(MAYA);
    save(store, [rec('2026-12-02T10:00:00')]);
    store.leaveAccount({ keepUnsaved: true });
    assert.deepStrictEqual(store.history(), []);
    store.setAccount(MAYA);
    assert.strictEqual(store.outgoing().checkIns.length, 1);
});

test('personal touches come from the student\'s own history', () => {
    const history = [
        rec('1', { chosen_word: 'lonely', actions_feedback: { Walk: 1, Nap: 0 } }),
        rec('2', { chosen_word: 'lonely', actions_feedback: { Walk: 0.5, Nap: 0.5 } })
    ];
    assert.deepStrictEqual(wordCounts(history), { lonely: 2 });
    assert.deepStrictEqual(helpfulActions(history), ['Walk']);
});

test('the usual word is one chosen more than once after the same line, topic counting double', () => {
    const past = (day, line, chosen_word, topic) => rec(`2026-12-0${day}T10:00:00`, { user_responses: { bad_thought: line }, chosen_word, topic });
    const now = past(9, 'exhausted', undefined, 'Classes');
    const drained = [past(1, 'exhausted', 'drained', 'Classes'), past(2, 'exhausted', 'drained', 'Classes')];

    assert.strictEqual(usualWord([], now), null);
    assert.strictEqual(usualWord(drained.slice(1), now), null, 'once is not a habit');
    assert.strictEqual(usualWord(drained, now), 'drained');
    assert.strictEqual(usualWord(drained, past(9, 'go_wrong')), null, 'a different line');
    const sleepy = [3, 4, 5].map(day => past(day, 'exhausted', 'sleepy', 'Family'));
    assert.strictEqual(usualWord([...drained, ...sleepy], now), 'drained', '2 about classes beat 3 about family');
    assert.strictEqual(usualWord([...drained, ...sleepy], { ...now, topic: 'Money' }), 'sleepy');
    const unsure = [past(1, 'unsure', 'numb'), past(2, 'unsure', 'numb')];
    assert.strictEqual(usualWord(unsure, past(9, 'unsure')), null, '“Not sure” is not a line');
    assert.strictEqual(usualWord([...drained, { ...now, chosen_word: 'sleepy' }, past(8, 'exhausted', 'sleepy')], now), 'drained', 'this check-in does not count');
    assert.strictEqual(usualWord([rec('2026-11-01T10:00:00', { chosen_word: 'sad' })], now), null, 'older check-ins have no line');
});

test('topics and scores go to the account; notes, typed words, lessons and settings stay here', () => {
    const storage = memory();
    const store = create(storage);
    store.setAccount({ ...MAYA, topics: true });
    save(store, [
        rec('2026-12-01T10:00:00', { chosen_word: 'homesick', topic: 'Home', naming_helped: 1, note: 'private' }),
        rec('2026-12-02T10:00:00', { chosen_word: 'blergh', own_word: true })
    ]);
    store.setItem('moodlens_wellbeing', '[{"week":1,"score":52}]');
    store.setItem('moodlens_lessons', '[{"text":"private"}]');
    store.saveSettings({ campus: '555 0142' });
    const sent = store.outgoing();
    assert.doesNotMatch(JSON.stringify(sent), /private|blergh|own_word|0142/);
    assert.strictEqual(sent.checkIns[0].topic, 'Home');
    assert.deepStrictEqual(sent.items.map(i => i.name), ['moodlens_wellbeing']);

    // The account's copy comes back without them; this browser puts them back.
    store.markSaved(sent);
    store.receive(sent.checkIns, sent.items);
    assert.strictEqual(store.history()[0].note, 'private');
    assert.strictEqual(store.history()[1].chosen_word, 'blergh');

    assert.match(JSON.stringify(store.exportData()), /private.*0142/);
    store.removeAll();
    assert.deepStrictEqual([...storage.map.keys()], ['moodlens_account']);
});

test('deleting everything clears this browser with or without an account', () => {
    const storage = memory();
    const store = create(storage);
    save(store, [rec('2026-12-01T10:00:00', { note: 'before signing in' })]);
    store.saveSettings({ campus: '555 0142' });
    store.setAccount(MAYA);
    save(store, [rec('2026-12-02T10:00:00', { note: 'after' })]);
    storage.setItem('another_site_setting', '1');
    store.eraseBrowser();
    assert.deepStrictEqual([...storage.map.keys()], ['moodlens_account', 'another_site_setting']);
});

test('pausing an account keeps its copy for later', () => {
    const store = create(memory());
    store.setAccount(MAYA);
    save(store, [rec('2026-12-02T10:00:00', { note: 'mine' })]);
    store.pauseAccount();
    assert.deepStrictEqual(store.history(), []);
    store.setAccount(MAYA);
    assert.strictEqual(store.history()[0].note, 'mine');
});

test('milestones are the first check-in, the first return, and the first one a week later', () => {
    const at = (...times) => milestones(times.map(t => rec(t)));
    assert.deepStrictEqual(at(), []);
    assert.deepStrictEqual(at('2026-12-01T10:00:00'), ['first_check_in']);
    // The same sitting isn't a return, and neither is a chain of them.
    assert.deepStrictEqual(at('2026-12-01T10:00:00', '2026-12-01T10:40:00'), []);
    assert.deepStrictEqual(at('2026-12-01T10:00:00', '2026-12-01T10:40:00', '2026-12-01T11:20:00'), []);
    assert.deepStrictEqual(at('2026-12-01T10:00:00', '2026-12-01T11:00:00'), ['returned']);
    // Each counts once.
    assert.deepStrictEqual(at('2026-12-01T10:00:00', '2026-12-01T15:00:00', '2026-12-03T10:00:00'), []);
    assert.deepStrictEqual(at('2026-12-01T10:00:00', '2026-12-03T10:00:00', '2026-12-08T10:00:00'), ['came_back']);
    assert.deepStrictEqual(at('2026-12-01T10:00:00', '2026-12-08T10:00:00', '2026-12-20T10:00:00'), []);
    // Someone whose first return is after a week counts in both.
    assert.deepStrictEqual(at('2026-12-01T10:00:00', '2026-12-08T10:00:00'), ['returned', 'came_back']);
});

test('topics wait in this browser until their owner agrees to save them', () => {
    const store = create(memory());
    store.setAccount(MAYA);
    save(store, [rec('2026-12-01T10:00:00', { topic: 'Family' }), rec('2026-12-02T10:00:00')]);
    const sent = store.outgoing();
    assert.ok(!JSON.stringify(sent).includes('Family'));
    store.markSaved(sent);
    store.receive(sent.checkIns, []);
    assert.strictEqual(store.history()[0].topic, 'Family');
    assert.deepStrictEqual(store.unsaved().check_ins, []);

    store.setAccount({ ...MAYA, topics: true });
    store.receive(sent.checkIns, []);
    assert.deepStrictEqual(store.outgoing().checkIns.map(r => r.topic), ['Family']);
    store.markSaved(store.outgoing());
    store.receive([rec('2026-12-01T10:00:00', { topic: 'Family' }), rec('2026-12-02T10:00:00')], []);
    assert.deepStrictEqual(store.unsaved().check_ins, []);
});

test('the AI answer follows the account, and "Delete everything" clears it', () => {
    const first = create(memory());
    first.setAccount(MAYA);
    assert.strictEqual(first.ai(), undefined);
    first.saveAi(false);
    const { items } = first.outgoing();
    assert.deepStrictEqual(items, [{ name: 'moodlens_ai', value: { on: false } }]);

    const second = create(memory());
    second.setAccount(MAYA);
    assert.strictEqual(second.receive([], items), true);
    assert.strictEqual(second.ai(), false); // so it isn't asked again here
    second.eraseBrowser();
    assert.strictEqual(second.ai(), undefined);
});

test('an AI answer given before accounts saved it still counts', () => {
    const store = create(memory());
    store.saveSettings({ ai: true });
    assert.strictEqual(store.ai(), true);
    store.saveAi(false);
    assert.strictEqual(store.ai(), false);
});
