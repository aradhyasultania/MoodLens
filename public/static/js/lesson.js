// The weekly lesson: the word used most this week beside a close one, on a dial.
// Then the student's own days, and one line about the other word.

(function () {
    const { WORDS, still, $, $$, escapeHTML, capital, shapeSVG, colourOf, refocus, toast, panel, watchForCrisis } = window.MoodLensWords;
    const Store = window.MoodLensStore;
    const TIMES = ['', 'once', 'twice', 'three times', 'four times', 'five times'];

    const lesson = window.MoodLensInsights.pickLesson(WORDS, Store.history(), Date.now())
        // Nothing named this week yet: a pair many people mix up.
        || { focus: 'anxious', other: 'dread', difference: WORDS.anxious.card.near.find(n => n.word === 'dread').difference, days: [] };
    const { focus, other } = lesson;

    // ---- The dial ----
    const stage = panel($('#stage'));
    const dial = $('#dial');
    const word = $('.panel-word', $('#stage'));
    const text = $('#dialText');

    const meaning = (w) => `${WORDS[w].card.definition} For example: ${WORDS[w].example}`;

    function turn() {
        const at = Number(dial.value);
        const near = at < 50 ? focus : other;
        // Most out of focus halfway, where the two words meet.
        const blur = Math.max(0, 1 - Math.abs(at - 50) / 38);
        stage.show({ colour: colourOf(near), shape: WORDS[near].shape, soft: blur * 5 });
        word.textContent = near;
        word.style.filter = `blur(${(blur * innerWidth / 70).toFixed(1)}px)`;
        const line = at < 34 ? meaning(focus) : at > 66 ? meaning(other) : lesson.difference;
        if (text.textContent !== line) {
            text.textContent = line;
            refocus(text);
        }
        dial.setAttribute('aria-valuetext', near);
        $('#dialScale').style.backgroundPositionX = `${-at * 1.4}px`;
    }

    // Turn it a little once, to show that it moves.
    let demo = 0;
    function showDial() {
        const started = performance.now();
        demo = requestAnimationFrame(function sweep(now) {
            const t = Math.min(1, Math.max(0, now - started) / 1600);
            dial.value = Math.sin(t * Math.PI) * 62;
            turn();
            demo = t < 1 ? requestAnimationFrame(sweep) : 0;
        });
    }
    dial.addEventListener('pointerdown', () => cancelAnimationFrame(demo));
    dial.addEventListener('input', () => { cancelAnimationFrame(demo); turn(); });

    $('#lessonTitle').textContent = lesson.times
        ? `You used “${focus}” ${TIMES[lesson.times] || `${lesson.times} times`} this week. Could ${lesson.times === 1 ? 'it' : 'one of those'} be “${other}”?`
        : `${capital(focus)} or ${other}?`;
    $('#dialLabel').textContent = `Turn from ${focus} to ${other}`;
    $('#endA').textContent = capital(focus);
    $('#endB').textContent = capital(other);
    turn();
    if (!still) showDial();

    // ---- Look back at your own days ----
    const day = (c) => new Date(c.timestamp).toLocaleDateString(undefined, { weekday: 'long' });
    if (lesson.days.length) {
        $('#look').hidden = false;
        $('#lookText').textContent = `You called ${lesson.days.length === 1 ? 'this' : 'these'} “${focus}”. Would you still? There is no right answer.`;
        $('#lookDays').innerHTML = lesson.days.slice(0, 6).map(c => `
            <div class="look-day mood-${colourOf(focus)}" data-at="${escapeHTML(c.timestamp)}">
                <div class="look-head"><span>${day(c)}${c.topic ? `, ${escapeHTML(c.topic.toLowerCase())}` : ''}</span><i>${shapeSVG(WORDS[focus].shape)}</i></div>
                <p class="look-note">${escapeHTML(c.note || 'You didn’t write a note that day.')}</p>
                <div class="chips" role="group" aria-label="Which word fits ${day(c)}?">${[focus, other].map(w => `<button type="button" class="chip" data-word="${w}" aria-pressed="${w === focus}">${capital(w)}</button>`).join('')}</div>
            </div>`).join('');
    }
    $('#lookDays').addEventListener('click', (event) => {
        const chip = event.target.closest('.chip');
        if (!chip || chip.getAttribute('aria-pressed') === 'true') return;
        const box = chip.closest('.look-day');
        const chosen = chip.dataset.word;
        Store.updateCheckIn(box.dataset.at, r => { r.chosen_word = chosen; });
        $$('.chip', box).forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
        box.className = `look-day mood-${colourOf(chosen)}`;
        const shape = $('i', box);
        shape.innerHTML = shapeSVG(WORDS[chosen].shape);
        refocus(shape);
        toast(`${day({ timestamp: box.dataset.at })} is now ${chosen}`);
    });

    // ---- When did you last feel it? ----
    const question = `When did you last feel ${other}?`;
    const mine = (l) => l.focus === focus && l.other === other;
    const field = $('#lastText');
    $('#lastTitle').textContent = $('#lastLabel').textContent = question;
    $('#readMore').textContent = `Read more about ${other}`;
    $('#readMore').dataset.card = other;
    field.value = (Store.lessons().find(mine) || {}).text || '';
    field.addEventListener('input', () => watchForCrisis($('#lastHelp'), field.value));
    $('#lastForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const line = field.value.trim();
        if (!line) return field.focus();
        Store.setItem(Store.LESSONS_KEY, JSON.stringify([
            ...Store.lessons().filter(l => !mine(l)), { at: new Date().toISOString(), focus, other, text: line }
        ]));
        toast('Saved with this lesson');
    });
})();
