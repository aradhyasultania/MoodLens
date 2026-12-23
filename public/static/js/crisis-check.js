// Looks for crisis language in what a student types, before anything is saved
// or sent, and shows where to get help. The phrases come from src/core/safety.py, so the browser and the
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

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { create };
        return;
    }
    root.MoodLensCrisis = create(root.MOODLENS_CRISIS);

    function crisisHTML(level) {
        const call = (number, first) => `<a class="btn${first ? ' help' : ''}" href="tel:${number}">Call ${number}</a>`;
        return `<div class="help-panel" role="alert">
            <h2>This sounds really heavy. You don’t have to carry it alone.</h2>
            <p>${level === 'imminent'
                ? 'If you might act on this soon, call 911 now. You can also talk to someone at 988, free, day or night.'
                : 'If you might hurt yourself, talk to someone now. It’s free and open day and night.'}</p>
            <div class="help-actions">
                ${level === 'imminent' ? call('911', true) + call('988') : call('988', true)}
                <a class="btn" href="sms:988">Text 988</a>
                <button type="button" class="btn quiet" data-help>More options</button>
            </div>
        </div>`;
    }
    // Keep `box` showing help for as long as `text` sounds like a crisis.
    function watchForCrisis(box, text) {
        const level = root.MoodLensCrisis(text);
        if (box.dataset.level === level) return level;
        const isNew = !box.innerHTML;
        box.dataset.level = level;
        box.innerHTML = level === 'none' ? '' : crisisHTML(level);
        if (level !== 'none' && isNew) box.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        return level;
    }
    document.addEventListener('click', (event) => {
        if (event.target.closest('[data-help]')) document.getElementById('helpSheet').showModal();
    });

    root.MoodLensCrisisHelp = { crisisHTML, watchForCrisis };
})(typeof window !== 'undefined' ? window : globalThis);
