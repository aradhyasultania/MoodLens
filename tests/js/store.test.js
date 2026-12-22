const test = require('node:test');
const assert = require('node:assert');
const { create, mergeHistory, wordCounts, helpfulActions, HISTORY_KEY, VOICE_KEY } = require('../../public/static/js/store.js');

function memory() {
    const map = new Map();
    return {
        map,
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
