// Shared by the pages built around single words: the colour panel with its
// moving shape, the word card, help for crisis language, and small helpers.

(function () {
    const { words: WORDS, moods: MOODS, categories: CATEGORIES, fallbackAction: FALLBACK } = window.MOODLENS_WORDS;
    const Shape = window.MoodLensShape;
    const Store = window.MoodLensStore;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = (selector, within) => (within || document).querySelector(selector);
    const $$ = (selector, within) => [...(within || document).querySelectorAll(selector)];
    const escapeHTML = (value) => String(value).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
    const capital = (text) => text[0].toUpperCase() + text.slice(1);

    // ---- Words, moods and shapes ----
    const BLANK = 'mfn-';
    const ANSWERS = [
        ['energy_level', { h: 'high', m: 'moderate', l: 'low' }],
        ['thoughts', { r: 'racing', f: 'flowing', s: 'stuck' }],
        ['physical', { t: 'tense', n: 'neutral', r: 'relaxed' }],
        ['feeling_like', { c: 'crying', s: 'screaming', l: 'laughing', n: 'nothing' }]
    ];
    const answers = (code) => Object.fromEntries(ANSWERS.map(([id, letters], i) => [id, letters[code[i]]]));
    const drawn = {};
    const shapeSVG = (code) => drawn[code] || (drawn[code] = Shape.shapeSVG(answers(code)));
    const mood = (name) => MOODS.find(m => m.mood === name);
    const familyOf = (word) => mood(WORDS[word].mood).family;

    // What to draw for a check-in: the student's own answers, or their word's shape.
    function answersFor(checkIn) {
        if (Object.keys(checkIn.user_responses || {}).length) return checkIn.user_responses;
        const word = !checkIn.own_word && WORDS[checkIn.chosen_word];
        return answers((word || mood(checkIn.emotion)).shape);
    }

    // ---- Small motions ----
    function refocus(el) {
        el.classList.remove('refocus');
        void el.offsetWidth;
        el.classList.add('refocus');
    }
    function toast(text) {
        document.querySelectorAll('.toast').forEach(t => t.remove());
        const note = document.createElement('div');
        note.className = 'toast';
        note.setAttribute('role', 'status');
        note.textContent = text;
        // A modal sheet covers everything else on the page.
        ($('dialog[open]') || document.body).append(note);
        setTimeout(() => note.remove(), 2800);
    }

    // A colour field with one moving shape, and maybe a word and a note.
    function panel(root) {
        const holder = $('.panel-shape', root);
        const shape = Shape.live(holder, answers(BLANK), { follow: root });
        let code = BLANK;
        return {
            pulse: (strength) => shape.pulse(strength || 1.8),
            soften: (amount) => shape.soften(amount),
            // Grow or shrink the shape over `ms`, for breathing and scores.
            size(scale, ms) {
                holder.style.transition = still ? '' : `scale ${ms || 500}ms cubic-bezier(.4, 0, .3, 1)`;
                holder.style.scale = scale;
            },
            show(next) {
                if (next.shape && next.shape !== code) {
                    code = next.shape;
                    shape.set(answers(code));
                }
                if (next.family) Shape.bloom(root, next.family, next.origin);
                if (next.soft !== undefined) shape.soften(next.soft);
                const word = $('.panel-word', root);
                if (next.word !== undefined && word.textContent !== next.word) {
                    word.textContent = next.word;
                    refocus(word);
                }
                if (next.note !== undefined) $('.panel-note', root).textContent = next.note;
            }
        };
    }

    // ---- Help for crisis language ----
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
        const level = window.MoodLensCrisis(text);
        if (box.dataset.level === level) return level;
        const isNew = !box.innerHTML;
        box.dataset.level = level;
        box.innerHTML = level === 'none' ? '' : crisisHTML(level);
        if (level !== 'none' && isNew) box.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
        return level;
    }
    document.addEventListener('click', (event) => {
        if (event.target.closest('[data-help]')) document.getElementById('helpSheet').showModal();
    });

    // ---- The word card ----
    const actionHTML = (action) => `
        <p class="act-title">${escapeHTML(action.text)}</p>
        <p>${escapeHTML(action.why)} <a class="small" href="${escapeHTML(action.source.url)}" target="_blank" rel="noopener">${escapeHTML(action.source.title)}</a></p>`;
    const nearHTML = (items) => `<div class="near">${items.map(({ word, text, attr }) => `
        <button type="button" ${attr}="${word}" class="mood-${familyOf(word)}"><i>${shapeSVG(WORDS[word].shape)}</i><span><b>${word}</b>${text}</span></button>`).join('')}</div>`;

    const card = document.getElementById('wordCard');
    let cardPanel = null;

    function openCard(word, from) {
        const { card: c, shape } = WORDS[word];
        const opening = !card.open;
        if (opening) card.showModal();
        card.scrollTop = 0;
        const last = Store.history().filter(r => r.chosen_word === word).pop();
        cardPanel = cardPanel || panel($('.panel', card));
        cardPanel.show({
            shape, family: familyOf(word), word,
            note: last ? `Last used ${new Date(last.timestamp).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}` : 'You haven’t used this one yet.'
        });
        const body = document.getElementById('wordCardBody');
        body.innerHTML = `
            <h2 class="display" id="wordCardTitle">${capital(word)}</h2>
            <p class="card-lead">${escapeHTML(c.definition)}</p>
            <div class="section"><h3 class="section-title">How it’s different</h3>
                ${nearHTML(c.near.map(n => ({ word: n.word, text: escapeHTML(n.difference), attr: 'data-card' })))}</div>
            <div class="section card-two">
                <div><h3 class="section-title">In your body</h3><p>${escapeHTML(c.body)}</p></div>
                <div><h3 class="section-title">On campus</h3>${c.situations.map(s => `<p>${escapeHTML(s)}</p>`).join('')}</div>
            </div>
            <div class="section"><h3 class="section-title">What can help</h3>${c.actions.map(a => `<div class="act">${actionHTML(a)}</div>`).join('')}</div>
            <div class="section"><h3 class="section-title">Fun fact</h3><p>${escapeHTML(c.fact)}</p></div>
            <div class="section"><a class="btn primary" href="/name?word=${encodeURIComponent(word)}">I feel this now</a></div>`;
        refocus(body);
        body.focus({ preventScroll: true });
        if (opening && !still) {
            // The card grows out of whatever was pressed.
            const box = from.getBoundingClientRect();
            const at = `${box.left + box.width / 2}px ${box.top + box.height / 2}px`;
            card.animate({ clipPath: [`circle(40px at ${at})`, `circle(150vmax at ${at})`] }, { duration: 750, easing: 'cubic-bezier(.3, .7, .2, 1)' });
        }
    }
    document.addEventListener('click', (event) => {
        const button = event.target.closest('[data-card]');
        if (button) openCard(button.dataset.card, button);
    });

    window.MoodLensWords = {
        WORDS, MOODS, CATEGORIES, FALLBACK, BLANK, still, $, $$, escapeHTML, capital, answers, answersFor, shapeSVG,
        mood, familyOf, refocus, toast, panel, crisisHTML, watchForCrisis, actionHTML, nearHTML
    };
})();
