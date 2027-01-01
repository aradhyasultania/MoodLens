// What MoodLens remembers in this browser.
//
// MoodLensStore works like localStorage. While a student is signed in it keeps
// their history under their account id, apart from anything this browser holds
// without an account, and notes what still has to be saved to the account.

(function (root) {
    const HISTORY_KEY = 'moodlens_check_ins';
    const VOICE_KEY = 'moodlens_voice_baseline_v2';
    // Besides check-ins, these are saved to the account. Each holds JSON.
    const WELLBEING_KEY = 'moodlens_wellbeing';
    // Whether AI may read what they write, as { on: true or false }.
    const AI_KEY = 'moodlens_ai';
    const ITEM_KEYS = [VOICE_KEY, WELLBEING_KEY, AI_KEY];
    // These stay in this browser: lessons can hold what a student wrote.
    const LESSONS_KEY = 'moodlens_lessons';
    const SETTINGS_KEY = 'moodlens_settings';
    const BROWSER_KEYS = [LESSONS_KEY, SETTINGS_KEY];
    // Older keys that are only ever deleted.
    const OLD_KEYS = ['moodlens_voice_baseline'];
    const ACCOUNT_KEY = 'moodlens_account';
    const UNSAVED_KEY = 'moodlens_unsaved';
    const MAX_CHECK_INS = 1000;
    // Only these parts of a check-in go to the account. Anything a student
    // writes is left out on purpose: add a field here only if it holds no free text.
    const SAVED_FIELDS = [
        'timestamp', 'date', 'time', 'day_of_week', 'hour', 'emotion', 'emotion_name', 'confidence',
        'indicators', 'user_responses', 'face_mood', 'voice_mood', 'chosen_word', 'actions_feedback',
        'topic', 'naming_helped'
    ];

    function parse(text, fallback) {
        try {
            return JSON.parse(text) || fallback;
        } catch (error) {
            return fallback;
        }
    }

    function forAccount(record, topics) {
        // A word the student typed themselves is their writing, so it stays here.
        // What it was about stays here too, until they've agreed to save that.
        const fields = SAVED_FIELDS.filter(f => record[f] !== undefined
            && !(f === 'chosen_word' && record.own_word) && !(f === 'topic' && !topics));
        return Object.fromEntries(fields.map(f => [f, record[f]]));
    }

    // Timestamps of records that are new or different.
    function changedRecords(before, after) {
        const old = new Map(before.map(r => [r.timestamp, JSON.stringify(r)]));
        return after.filter(r => old.get(r.timestamp) !== JSON.stringify(r)).map(r => r.timestamp);
    }

    // The account's copy wins, except for records this browser hasn't saved yet.
    // Fields that never leave this browser are put back.
    function mergeHistory(saved, local, unsaved) {
        const here = new Map(local.map(r => [r.timestamp, r]));
        const merged = new Map(saved.map(r => [r.timestamp, { ...here.get(r.timestamp), ...r }]));
        local.filter(r => unsaved.includes(r.timestamp)).forEach(r => merged.set(r.timestamp, r));
        return [...merged.values()].sort((a, b) => a.timestamp < b.timestamp ? -1 : 1).slice(-MAX_CHECK_INS);
    }

    function wordCounts(history) {
        const counts = {};
        history.forEach(r => { if (r.chosen_word) counts[r.chosen_word] = (counts[r.chosen_word] || 0) + 1; });
        return counts;
    }

    // The word this student keeps choosing when they pick the same line as in `now`
    // ("I'm exhausted"), or null. The same topic counts double, and once isn't a habit.
    function usualWord(history, now) {
        const LINES = ['good_thought', 'okay_thought', 'bad_thought'];
        const lines = (r) => LINES.map(q => (r.user_responses || {})[q]).filter(v => v && v !== 'unsure');
        const alike = history.filter(r => r.chosen_word && r.timestamp !== now.timestamp
            && lines(r).some(line => lines(now).includes(line)));
        const points = {};
        alike.forEach(r => { points[r.chosen_word] = (points[r.chosen_word] || 0) + (now.topic && r.topic === now.topic ? 2 : 1); });
        const times = wordCounts(alike);
        // Newest first, so a tie goes to the word used most recently.
        return [...alike].reverse().map(r => r.chosen_word).filter(word => times[word] > 1)
            .reduce((best, word) => best && points[best] >= points[word] ? best : word, null);
    }

    // What a check-in just added to `history` means for the site totals: someone's
    // first one, their first return, or their first one a week or more after the first.
    // An hour since the last check-in makes a return; sooner is the same sitting.
    function milestones(history) {
        if (!history.length) return [];
        if (history.length === 1) return ['first_check_in'];
        const HOUR = 60 * 60 * 1000;
        const since = (r, earlier) => new Date(r.timestamp) - new Date(earlier.timestamp);
        const newest = history.length - 1;
        const reached = [];
        if (history.findIndex((r, i) => i > 0 && since(r, history[i - 1]) >= HOUR) === newest) reached.push('returned');
        if (history.findIndex(r => since(r, history[0]) >= 7 * 24 * HOUR) === newest) reached.push('came_back');
        return reached;
    }

    // Actions the student said helped at least a little, on average.
    function helpfulActions(history) {
        const scores = {};
        history.forEach(r => Object.entries(r.actions_feedback || {}).forEach(([name, score]) => {
            (scores[name] = scores[name] || []).push(score);
        }));
        return Object.keys(scores).filter(name => scores[name].reduce((a, b) => a + b, 0) / scores[name].length >= 0.5);
    }

    function create(storage) {
        const account = () => parse(storage.getItem(ACCOUNT_KEY), null);
        const scoped = (key) => account() ? `${key}@${account().id}` : key;
        const read = (key) => parse(storage.getItem(key), []);
        const unsaved = () => ({ check_ins: [], items: [], ...parse(storage.getItem(scoped(UNSAVED_KEY)), {}) });

        function markUnsaved(checkIns, items) {
            const now = unsaved();
            storage.setItem(scoped(UNSAVED_KEY), JSON.stringify({
                check_ins: [...new Set([...now.check_ins, ...checkIns])],
                items: [...new Set([...now.items, ...items])]
            }));
            if (store.onUnsaved) store.onUnsaved();
        }

        const store = {
            onUnsaved: null,
            account,
            unsaved,
            history: () => read(scoped(HISTORY_KEY)),
            // Check-ins made here without an account.
            deviceHistory: () => read(HISTORY_KEY),
            wellbeing: () => read(scoped(WELLBEING_KEY)),
            lessons: () => read(scoped(LESSONS_KEY)),
            settings: () => parse(storage.getItem(scoped(SETTINGS_KEY)), {}),
            saveSettings: (change) => store.setItem(SETTINGS_KEY, JSON.stringify({ ...store.settings(), ...change })),
            // True, false, or undefined before they've been asked. Answers from before
            // December 23, 2026 are in the settings.
            ai: () => parse(store.getItem(AI_KEY), { on: store.settings().ai }).on,
            saveAi: (on) => store.setItem(AI_KEY, JSON.stringify({ on })),
            addCheckIn: (record) => store.setItem(HISTORY_KEY, JSON.stringify([...store.history(), record].slice(-MAX_CHECK_INS))),
            // Change one check-in, found by its timestamp.
            updateCheckIn(timestamp, change) {
                const history = store.history();
                const record = history.find(r => r.timestamp === timestamp);
                if (!record) return;
                change(record);
                store.setItem(HISTORY_KEY, JSON.stringify(history));
            },

            getItem: (key) => storage.getItem(scoped(key)),
            setItem(key, value) {
                const before = account() && key === HISTORY_KEY ? store.history() : null;
                storage.setItem(scoped(key), value);
                if (before) markUnsaved(changedRecords(before, parse(value, [])), []);
                else if (account() && ITEM_KEYS.includes(key)) markUnsaved([], [key]);
            },
            removeItem: (key) => storage.removeItem(scoped(key)),
            removeAll() {
                [HISTORY_KEY, ...ITEM_KEYS, ...BROWSER_KEYS, ...OLD_KEYS, UNSAVED_KEY].forEach(key => storage.removeItem(scoped(key)));
            },

            // Everything MoodLens keeps in this browser, signed in or not. Who is
            // signed in stays, so the page can carry on.
            eraseBrowser() {
                const ours = [HISTORY_KEY, ...ITEM_KEYS, ...BROWSER_KEYS, ...OLD_KEYS, UNSAVED_KEY, 'moodlens_started', 'moodlens_visit'];
                const stored = Array.from({ length: storage.length }, (_, i) => storage.key(i));
                stored.filter(key => ours.includes(key.split('@')[0])).forEach(key => storage.removeItem(key));
            },

            setAccount: (details) => storage.setItem(ACCOUNT_KEY, JSON.stringify(details)),
            // Stop using the account, but leave its copy here for when it's back.
            pauseAccount: () => storage.removeItem(ACCOUNT_KEY),
            // Leave the account; its copy here goes too, unless asked to keep what isn't saved yet.
            leaveAccount({ keepUnsaved = false } = {}) {
                const waiting = unsaved();
                if (!keepUnsaved || !(waiting.check_ins.length || waiting.items.length)) store.removeAll();
                storage.removeItem(ACCOUNT_KEY);
            },

            // What to send, exactly as it is now.
            outgoing() {
                const waiting = unsaved();
                return {
                    checkIns: store.history().filter(r => waiting.check_ins.includes(r.timestamp)).map(r => forAccount(r, account().topics)),
                    items: waiting.items.map(name => ({ name, value: read(scoped(name)) }))
                };
            },
            // Forget what was sent, unless it changed again in the meantime.
            markSaved(sent) {
                const current = store.outgoing();
                const same = (list, entry) => list.some(x => JSON.stringify(x) === JSON.stringify(entry));
                storage.setItem(scoped(UNSAVED_KEY), JSON.stringify({
                    check_ins: current.checkIns.filter(r => !same(sent.checkIns, r)).map(r => r.timestamp),
                    items: current.items.filter(i => !same(sent.items, i)).map(i => i.name)
                }));
            },
            // Take in the account's copy. Returns true when something here changed.
            receive(checkIns, items) {
                const waiting = unsaved();
                const before = storage.getItem(scoped(HISTORY_KEY)) || '[]';
                const aiBefore = store.ai();
                const after = JSON.stringify(mergeHistory(checkIns, store.history(), waiting.check_ins));
                storage.setItem(scoped(HISTORY_KEY), after);
                ITEM_KEYS.filter(name => !waiting.items.includes(name)).forEach(name => {
                    const item = items.find(i => i.name === name);
                    if (item) storage.setItem(scoped(name), JSON.stringify(item.value));
                    else storage.removeItem(scoped(name));
                });
                // Topics kept here from before they agreed to save them.
                if (account().topics) {
                    const sent = new Map(checkIns.map(r => [r.timestamp, r]));
                    const held = store.history().filter(r => r.topic && sent.has(r.timestamp) && !sent.get(r.timestamp).topic);
                    if (held.length) markUnsaved(held.map(r => r.timestamp), []);
                }
                return before !== after || store.ai() !== aiBefore;
            },
            // Move check-ins made without an account into the signed-in account.
            adoptDeviceHistory() {
                const device = store.deviceHistory();
                const had = new Set(store.history().map(r => r.timestamp));
                const extra = device.filter(r => !had.has(r.timestamp));
                store.setItem(HISTORY_KEY, JSON.stringify(mergeHistory(store.history(), extra, extra.map(r => r.timestamp))));
                [...ITEM_KEYS, ...BROWSER_KEYS].forEach(name => {
                    if (storage.getItem(name) && !store.getItem(name)) store.setItem(name, storage.getItem(name));
                });
                [HISTORY_KEY, ...ITEM_KEYS, ...BROWSER_KEYS, ...OLD_KEYS].forEach(key => storage.removeItem(key));
            },
            exportData() {
                const items = Object.fromEntries([...ITEM_KEYS, ...BROWSER_KEYS].map(name => [name, read(scoped(name))]));
                return { exported_at: new Date().toISOString(), account: account(), check_ins: store.history(), ...items };
            }
        };
        return store;
    }

    const api = { create, mergeHistory, wordCounts, usualWord, milestones, helpfulActions, HISTORY_KEY, VOICE_KEY, WELLBEING_KEY, AI_KEY, LESSONS_KEY, SETTINGS_KEY };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.MoodLensStore = Object.assign(create(root.localStorage), api);
    }
})(typeof window !== 'undefined' ? window : globalThis);
