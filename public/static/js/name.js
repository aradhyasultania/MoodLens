// "Name it yourself": type a feeling, choose a closer word if it's a broad
// one, say what it's about, and get one thing to try.

(function () {
    const { WORDS, MOODS, FALLBACK, BLANK, still, $, $$, escapeHTML, capital, shapeSVG, mood, colourOf, refocus, toast,
        panel, crisisHTML, watchForCrisis, actionHTML, nearHTML } = window.MoodLensWords;
    const Store = window.MoodLensStore;
    const TOPICS = ['Classes', 'An exam', 'Roommate', 'Friends', 'Relationship', 'Home', 'Money', 'A rejection', 'Something else'];
    const Ask = window.MoodLensAsk;
    const Settings = window.MoodLensSettings;
    const LOOSE = 6; // how soft the shape is before there is a word

    const sayPanel = $('#say');
    const input = $('#word');
    const hero = panel(sayPanel);
    const lens = panel($('#lens'));
    hero.soften(LOOSE);

    // This check-in so far. `own` is set for a word MoodLens doesn't know.
    let feeling = {};
    let saved = null;
    let asked = {}; // what this check-in has already counted
    let reach; // counts how far this check-in gets
    let changing = null; // the saved check-in whose word is being changed
    let breathing = 0;

    const known = (word) => WORDS[word] || null;
    const shapeOf = () => feeling.own ? mood(feeling.mood).shape : WORDS[feeling.word].shape;

    function step(html) {
        $('#say').hidden = true;
        $('#flow').hidden = false;
        document.body.classList.toggle('unsaved', !saved);
        const box = $('#step');
        box.innerHTML = html;
        refocus(box);
        box.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }

    // ---- 1. Say it ----
    const measure = document.createElement('canvas').getContext('2d');

    // Make the sentence as large as fits on one line.
    function fit() {
        measure.font = '700 100px "Familjen Grotesk"';
        const text = `I’m ${input.value || input.placeholder}`;
        const wide = (measure.measureText(text).width - 6 * text.length) / 100;
        const style = getComputedStyle(sayPanel);
        const room = sayPanel.clientWidth - parseFloat(style.paddingLeft) * 2;
        $('#sayForm').style.fontSize = `${Math.min(room / wide * 0.92, innerWidth * 0.14, innerHeight * 0.3, 224)}px`;
    }

    // Best match first: the word itself, then words that start with it, then hints.
    function matches(typed) {
        const all = Object.keys(WORDS);
        const found = [
            ...all.filter(w => w === typed),
            ...all.filter(w => w.startsWith(typed)),
            ...(typed.length > 2 ? all.filter(w => WORDS[w].hint.includes(typed)) : [])
        ];
        return [...new Set(found)].slice(0, innerWidth < 720 ? 3 : 5);
    }

    const look = (colour, shape, soft) => hero.show({ colour, shape, soft: soft ? LOOSE : 0, origin: innerWidth > 860 ? '74% 40%' : '60% 40%' });
    const moodButtons = () => `<div class="mood-grid">${MOODS.map(m => `
        <button type="button" class="mood-${m.colour}" data-mood="${m.mood}"><i>${shapeSVG(m.shape)}</i>${m.label}</button>`).join('')}</div>`;

    const typed = () => input.value.trim().toLowerCase().replace(/\s+/g, ' ');
    let shown = null;

    function suggest() {
        const text = typed();
        const found = text ? matches(text) : [];
        const close = found[0] && (found[0] === text || (text.length > 1 && found[0].startsWith(text)));
        if (close) look(colourOf(found[0]), WORDS[found[0]].shape, found[0] !== text);
        else look('none', BLANK, true);
        $('#suggestions').hidden = watchForCrisis($('#sayHelp'), text) !== 'none';

        const key = !text ? 'empty' : found.length ? found.join() : 'own';
        if (key === shown) return;
        shown = key;
        $('#suggestions').innerHTML = found.length
            ? `<div class="suggestions">${found.map(w => `<button type="button" data-word="${w}"><b>${w}</b>${escapeHTML(WORDS[w].hint)}</button>`).join('')}</div>`
            : `<p class="say-ask">${text ? 'That one’s yours, so we’ll keep it. Which group is it closest to?' : 'No word yet? Start with a group.'}</p>${moodButtons()}`;
    }

    function start() {
        stopBreathing();
        feeling = {};
        saved = null;
        asked = {};
        changing = null;
        reach = Settings.follow(Settings.NAMING, Settings.whoStarts());
        reach('name');
        sayAgain();
    }

    function sayAgain() {
        $('#flow').hidden = true;
        document.body.classList.remove('unsaved');
        $('#say').hidden = false;
        $('#say .section-title').textContent = changing ? `Change “${changing.chosen_word}” to another word` : 'Already have a word? Say it.';
        input.value = changing ? changing.chosen_word : '';
        suggest();
        fit();
        window.scrollTo(0, 0);
        // On a phone this would open the keyboard over the page.
        if (matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true });
        input.select();
    }

    function choose(word) {
        feeling = { word, mood: WORDS[word].mood };
        if (WORDS[word].broad) narrow();
        else about();
    }

    input.addEventListener('input', () => { fit(); suggest(); });
    window.addEventListener('resize', () => { if (!sayPanel.hidden) fit(); });
    $('#sayForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const [best] = typed() ? matches(typed()) : [];
        if (best) choose(best);
    });
    $('#suggestions').addEventListener('click', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.word) return choose(button.dataset.word);
        if (!typed()) return choose(mood(button.dataset.mood).label.toLowerCase());
        feeling = { word: typed(), mood: button.dataset.mood, own: true };
        about();
    });
    $('#suggestions').addEventListener('pointerover', (event) => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.dataset.word) look(colourOf(button.dataset.word), WORDS[button.dataset.word].shape, false);
        else look(mood(button.dataset.mood).colour, mood(button.dataset.mood).shape, true);
    });
    $('#suggestions').addEventListener('pointerleave', suggest);

    // ---- 2. A broad word: is another one closer? ----
    function narrow() {
        const broad = feeling.word;
        const closer = Object.keys(WORDS).filter(w => WORDS[w].mood === feeling.mood && w !== broad);
        const base = { colour: colourOf(broad), shape: WORDS[broad].shape, soft: LOOSE, word: broad, note: matchMedia('(hover: hover)').matches ? 'Point at a word to see it come into focus.' : 'Tap the word that fits.' };
        step(`
            <h1 class="prompt">${capital(broad)} covers a lot. Which word is closer?</h1>
            <div class="options">${closer.map(w => `<button type="button" class="option-card" data-word="${w}"><b>${w}</b><span>${escapeHTML(WORDS[w].hint)}</span><small>${escapeHTML(WORDS[w].example)}</small></button>`).join('')}</div>
            <div class="buttons"><button type="button" class="btn quiet" id="back">Back</button><button type="button" class="btn" id="keep">Just “${broad}” is right</button></div>`);
        lens.show(base);
        const options = $('.options');
        const preview = (event) => {
            const option = event.target.closest('[data-word]');
            if (option) lens.show({ shape: WORDS[option.dataset.word].shape, soft: 0, word: option.dataset.word });
        };
        options.addEventListener('pointerover', preview);
        options.addEventListener('focusin', preview);
        options.addEventListener('pointerleave', () => lens.show(base));
        options.addEventListener('click', (event) => {
            const option = event.target.closest('[data-word]');
            if (!option) return;
            feeling.word = option.dataset.word;
            about();
        });
        $('#keep').addEventListener('click', about);
        $('#back').addEventListener('click', sayAgain);
    }

    // ---- 3. What it's about ----
    function about() {
        reach('about');
        const hint = feeling.own ? 'Your own word.' : `${WORDS[feeling.word].hint}. For example: ${WORDS[feeling.word].example}`;
        const before = changing || {};
        const verb = !changing ? 'Lock in' : before.chosen_word === feeling.word ? 'Keep' : 'Change to';
        feeling.topic = before.topic;
        step(`
            <h1 class="prompt">What’s it about?</h1>
            <div class="chips" id="topics" role="group" aria-label="What it’s about">${TOPICS.map(t => `<button type="button" class="chip" aria-pressed="${t === before.topic}">${t}</button>`).join('')}</div>
            <div class="section">
                <label class="section-title" for="note">Say a little more, if you like</label>
                <textarea class="textarea" id="note" rows="4" maxlength="500" placeholder="What happened?">${escapeHTML(before.note || '')}</textarea>
                <p class="small">${aiOn()
                    ? 'This note is kept only in this browser. You turned on AI, so it’s also sent to find closer words and check for signs of a crisis, and MoodLens doesn’t keep it.'
                    : 'This note stays in this browser.'}</p>
            </div>
            <div id="noteHelp"></div>
            <div class="buttons apart"><button type="button" class="btn quiet" id="back">Back</button><button type="button" class="btn primary" id="save">${verb} “${escapeHTML(feeling.word)}”</button></div>
            <p class="small" id="saveStatus" role="status"></p>`);
        lens.show({ colour: mood(feeling.mood).colour, shape: shapeOf(), soft: 0, word: feeling.word, note: capital(hint) });
        watchForCrisis($('#noteHelp'), `${feeling.word}\n${before.note || ''}`);
        $('#topics').addEventListener('click', (event) => {
            const chip = event.target.closest('.chip');
            if (!chip) return;
            const on = chip.getAttribute('aria-pressed') !== 'true';
            $$('#topics .chip').forEach(c => c.setAttribute('aria-pressed', String(on && c === chip)));
            feeling.topic = on ? chip.textContent : null;
            lens.pulse();
        });
        $('#note').addEventListener('input', (event) => watchForCrisis($('#noteHelp'), `${feeling.word}\n${event.target.value}`));
        $('#back').addEventListener('click', sayAgain);
        $('#save').addEventListener('click', () => {
            feeling.note = $('#note').value.trim();
            try {
                save();
            } catch (error) {
                console.error('Could not save check-in:', error);
                saved = null;
                $('#saveStatus').textContent = 'That didn’t save. Your browser may be blocking storage for this site.';
                return;
            }
            result();
        });
    }

    // ---- 4. Save it, then one thing to try ----
    function save() {
        const now = new Date();
        const stamp = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
        feeling.isNew = !feeling.own && !Store.history().some(c => c.chosen_word === feeling.word && !(changing && c.timestamp === changing.timestamp));
        saved = changing ? { ...changing, emotion: feeling.mood, emotion_name: feeling.mood, chosen_word: feeling.word } : {
            timestamp: stamp,
            date: stamp.slice(0, 10),
            time: stamp.slice(11, 16),
            day_of_week: now.toLocaleDateString('en-US', { weekday: 'long' }),
            hour: now.getHours(),
            emotion: feeling.mood,
            emotion_name: feeling.mood,
            confidence: 1, // the student said so themselves
            indicators: [],
            user_responses: {},
            chosen_word: feeling.word
        };
        ['own_word', 'topic', 'note'].forEach(key => delete saved[key]);
        if (feeling.own) saved.own_word = true;
        if (feeling.topic) saved.topic = feeling.topic;
        if (feeling.note) saved.note = feeling.note;
        if (changing) {
            Store.updateCheckIn(saved.timestamp, r => {
                Object.keys(r).forEach(key => delete r[key]);
                Object.assign(r, saved);
            });
        } else {
            Store.addCheckIn(saved);
            window.MoodLensSettings.countCheckIn('named');
            reach('named');
        }
        changing = null;
    }

    function result() {
        const { word, own } = feeling;
        const card = !own && known(word).card;
        const actions = card ? card.actions : [FALLBACK];
        const level = window.MoodLensCrisis(`${word}\n${feeling.note || ''}`);
        let shownAction = 0;
        step(`
            <div id="resultHelp">${level === 'none' ? '' : crisisHTML(level)}</div>
            <h1 class="prompt">You’re feeling ${escapeHTML(word)}.</h1>
            <p class="lead">${escapeHTML(own ? 'Your own word, kept just as you said it.' : card.definition)}</p>
            ${own ? '' : `<p class="example">For example: ${escapeHTML(known(word).example)}</p>`}
            <p class="locked-note">Locked in and saved to your patterns.</p>
            <div class="buttons"><button type="button" class="btn" id="change">Change word</button>
                ${card ? `<button type="button" class="btn quiet" data-card="${word}">What makes it different</button>` : ''}</div>
            <div class="section">
                <h2 class="section-title">One thing to try</h2>
                <div class="act mood-${mood(feeling.mood).colour}"><div id="action"></div>
                    <div class="ask" id="tried"></div>
                    <div class="buttons"><button type="button" class="btn primary" id="breathe">Breathe with the shape</button>
                    ${actions.length > 1 ? '<button type="button" class="btn quiet" id="another">Show another</button>' : ''}</div></div>
            </div>
            ${document.body.dataset.ai && level === 'none' ? `
            <div class="section">
                <div class="switch-row"><div><h2 class="section-title" id="aiTitle">Other words to consider</h2>
                    <p class="small">Optional AI. When it’s on, your word and note are sent through MoodLens to Cloudflare’s AI, to find closer words and to show support lines if they sound like a crisis. MoodLens doesn’t keep them. You always pick.</p></div>
                    <button type="button" class="switch" role="switch" id="ai" aria-checked="${aiOn()}" aria-labelledby="aiTitle"></button></div>
                <div id="aiWords" aria-live="polite"></div>
            </div>` : ''}
            <div class="section buttons"><a class="btn primary" href="/history">See your patterns</a><button type="button" class="btn" id="again">Check in again</button></div>`);
        lens.show({ colour: mood(feeling.mood).colour, shape: shapeOf(), soft: 0, word, note: feeling.isNew ? 'A new word for your collection.' : 'Saved to your patterns.' });
        lens.pulse();

        const showAction = () => {
            stopBreathing();
            $('#action').innerHTML = actionHTML(actions[shownAction]);
            const name = Ask.actionName(actions[shownAction].text);
            Ask.askTried($('#tried'), (saved.actions_feedback || {})[name], (value) => {
                Ask.rateAction(saved, name, value);
                Store.updateCheckIn(saved.timestamp, r => { r.actions_feedback = saved.actions_feedback; });
                if (value === 1) lens.pulse();
            }, actions.length > 1 && (() => $('#another').click()));
            $('#breathe').hidden = !/slow breathing/.test(actions[shownAction].text);
        };
        showAction();
        if (actions.length > 1) {
            $('#another').addEventListener('click', () => {
                shownAction = (shownAction + 1) % actions.length;
                showAction();
                refocus($('#action'));
            });
        }
        $('#breathe').addEventListener('click', () => breathing ? stopBreathing() : breathe());
        $('#again').addEventListener('click', start);
        $('#change').addEventListener('click', () => {
            stopBreathing();
            changing = saved;
            sayAgain();
        });
        if ($('#ai')) {
            $('#ai').addEventListener('click', () => {
                Store.saveAi(!aiOn());
                $('#ai').setAttribute('aria-checked', String(aiOn()));
                suggestWords();
            });
            $('#aiWords').addEventListener('click', (event) => {
                const button = event.target.closest('[data-swap]');
                if (button) swap(button.dataset.swap);
            });
            suggestWords();
        }
        // Support lines come first, so nothing pops up over them.
        if (level === 'none') Ask.askClarity(asked, mood(feeling.mood).colour);
    }

    // ---- Breathing with the shape: two short breaths in, one long breath out ----
    const BREATH = [['In', 0.95, 1800], ['In again', 1.12, 1100], ['Slowly out', 0.6, 6000]];
    const BREATHS = 10;

    function breathe() {
        $('#breathe').textContent = 'Stop';
        if (innerWidth < 861) window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
        let i = 0;
        (function next() {
            if (i === BREATHS * BREATH.length) return stopBreathing();
            const [label, scale, ms] = BREATH[i % BREATH.length];
            lens.size(scale, ms);
            lens.show({ word: label, note: `Breath ${Math.floor(i / BREATH.length) + 1} of ${BREATHS}` });
            i += 1;
            breathing = setTimeout(next, ms);
        })();
    }
    function stopBreathing() {
        if (!breathing) return;
        clearTimeout(breathing);
        breathing = 0;
        lens.size(1);
        lens.show({ word: feeling.word, note: 'Saved to your patterns.' });
        $('#breathe').textContent = 'Breathe with the shape';
    }

    // ---- Optional AI: closer words, only after the student has named it ----
    const aiOn = () => Boolean(document.body.dataset.ai) && Store.ai() === true;

    // Whether the AI's words get picked, at most once each per check-in.
    function countOnce(step) {
        if (asked[step]) return;
        asked[step] = true;
        window.MoodLensSettings.countStep(step);
    }

    async function suggestWords() {
        const box = $('#aiWords');
        const say = (text) => { box.innerHTML = `<p class="small">${text}</p>`; };
        // A word that came from a suggestion doesn't need another request.
        if (!aiOn() || feeling.swapped) return box.replaceChildren();
        if (!feeling.note) return say('This needs a note to read, and you didn’t write one this time.');
        say('Reading your note…');
        try {
            const response = await fetch('/api/suggest-words', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ word: feeling.word, note: feeling.note })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            if (!box.isConnected || !aiOn()) return;
            if (data.risk !== 'none') {
                box.replaceChildren();
                $('#claritySheet').close();
                $('#resultHelp').innerHTML = crisisHTML(data.risk);
                $('#resultHelp').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
                return;
            }
            if (!data.suggestions.length) return say('Nothing closer this time. Your word may already fit.');
            box.innerHTML = nearHTML(data.suggestions.map(s => ({ word: s.word, text: `${escapeHTML(s.reason)} <q>${escapeHTML(s.quote)}</q>`, attr: 'data-swap' })));
            countOnce('ai_named_shown');
        } catch (error) {
            console.error('Word suggestions failed:', error);
            if (box.isConnected && aiOn()) say('Suggestions aren’t available right now. Your check-in is saved.');
        }
    }

    function swap(word) {
        feeling = { ...feeling, word, mood: WORDS[word].mood, own: false, isNew: !Store.history().some(c => c.chosen_word === word), swapped: true };
        const change = (r) => {
            r.chosen_word = word;
            r.emotion = r.emotion_name = feeling.mood;
            delete r.own_word;
        };
        change(saved);
        Store.updateCheckIn(saved.timestamp, change);
        countOnce('ai_named_picked');
        result();
        toast(`Changed to ${word}`);
    }

    start();
    document.fonts.ready.then(fit);
    const given = new URLSearchParams(location.search).get('word');
    window.MoodLensSettings.askAi(() => {
        if (!given || !known(given)) return;
        history.replaceState(null, '', '/name');
        feeling = { word: given, mood: WORDS[given].mood };
        about();
    });
})();
