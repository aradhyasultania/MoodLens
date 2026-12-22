// Looks for crisis language in what a student types, before anything is saved
// or sent. The phrases come from src/core/safety.py, so the browser and the
// server check the same list. It errs on the side of showing help.

(function (root) {
    function create({ phrases, cues }) {
        const crisis = new RegExp(`\\b(${phrases.join('|')})(?!\\w)`, 'im');
        const imminent = new RegExp(`\\b(${cues.join('|')})(?!\\w)`, 'i');
        const plain = (text) => text.replace(/[\u2018\u2019]/g, "'")
            .split(/\r?\n/).map(line => line.trim().replace(/\s+/g, ' ')).join('\n');

        // 'none', 'crisis', or 'imminent' when it comes with a plan, means or time.
        return (text) => {
            const clean = plain(text || '');
            if (!crisis.test(clean)) return 'none';
            return imminent.test(clean) ? 'imminent' : 'crisis';
        };
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = { create };
    else root.MoodLensCrisis = create(root.MOODLENS_CRISIS);
})(typeof window !== 'undefined' ? window : globalThis);
