// Patterns page: the last four weeks as shapes, read from the student's history.

(function () {
    const DAYS_SHOWN = 28;
    const FAMILY_NAMES = { red: 'Tense, upset', yellow: 'Upbeat', blue: 'Low, drained', green: 'Calm', grey: 'Flat' };
    const INSIGHT_TITLES = {
        most_common_emotion: 'Most common feeling',
        time_pattern: 'Time of day',
        recent_trend: 'Recent trend'
    };
    const Shape = window.MoodLensShape;
    const $ = (id) => document.getElementById(id);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const escapeHTML = (value) => String(value).replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
    const pad = (n) => String(n).padStart(2, '0');
    const dayAgo = (n) => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
    };
    const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    // The word the student chose is the truth; the first guess is only a fallback.
    const moodOf = (c) => WORD_MOODS[c.chosen_word] || c.emotion;
    const familyOf = (c) => MOOD_FAMILY[moodOf(c)] || 'grey';
    const wordOf = (c) => c.chosen_word || (MOOD_LABELS[c.emotion] || c.emotion).toLowerCase();

    let checkIns = [];
    let days = [];      // one entry per day, oldest first: that day's check-ins
    let period = DAYS_SHOWN;
    let picked = -1;
    let playing = 0;
    let pickedShape = null;

    function readHistory() {
        const stored = window.MoodLensStore.history();
        return Array.isArray(stored) ? stored.filter(c => c && c.date && c.emotion && c.timestamp) : [];
    }

    // ---- The month ----
    function renderDays() {
        days = Array.from({ length: DAYS_SHOWN }, (_, i) => {
            const date = dayAgo(DAYS_SHOWN - 1 - i);
            const key = dayKey(date);
            return {
                date,
                key,
                list: checkIns.filter(c => c.date === key).sort((a, b) => a.timestamp < b.timestamp ? 1 : -1)
            };
        });
        const names = days.slice(0, 7).map(d => `<span aria-hidden="true">${d.date.toLocaleDateString(undefined, { weekday: 'short' })}</span>`);
        const cells = days.map(({ date, list }, i) => {
            if (!list.length) return `<span class="day none" style="--i: ${i}" aria-hidden="true"></span>`;
            const label = `${date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}: ${wordOf(list[0])}`;
            return `<button type="button" class="day mood-${familyOf(list[0])}" style="--i: ${i}" data-i="${i}" aria-pressed="false" aria-label="${escapeHTML(label)}">${Shape.shapeSVG(list[0].user_responses)}</button>`;
        });
        $('days').innerHTML = names.concat(cells).join('');
    }

    function pick(i) {
        if (i === picked) return;
        picked = i;
        const { date, list } = days[i];
        document.querySelectorAll('button.day').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i)));
        Shape.bloom($('picked'), familyOf(list[0]), '50% 45%');
        pickedShape.set(list[0].user_responses);
        pickedShape.pulse(2.2);
        $('pickedDate').textContent = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
        const word = $('pickedWord');
        word.textContent = wordOf(list[0]);
        word.classList.remove('refocus');
        void word.offsetWidth;
        word.classList.add('refocus');
        $('pickedAlso').textContent = list.length > 1 ? `Earlier that day: ${list.slice(1).map(wordOf).join(', ')}` : '';
    }

    function stopPlaying() {
        clearInterval(playing);
        playing = 0;
        $('playMonth').textContent = 'Play my month';
        highlight();
    }

    function playMonth() {
        if (playing) return stopPlaying();
        const queue = days.map((d, i) => d.list.length ? i : -1).filter(i => i >= 0);
        document.querySelectorAll('.day.dim').forEach(b => b.classList.remove('dim'));
        picked = -1;
        pick(queue.shift());
        $('playMonth').textContent = 'Stop';
        playing = setInterval(() => queue.length ? pick(queue.shift()) : stopPlaying(), still ? 1500 : 750);
    }

    // Fade the days that don't match; no test means show the whole period.
    function highlight(test) {
        const from = dayKey(dayAgo(period - 1));
        document.querySelectorAll('button.day').forEach(b => {
            const { key, list } = days[b.dataset.i];
            b.classList.toggle('dim', key < from || Boolean(test && !list.some(test)));
        });
    }

    // ---- Words and mood mix for the chosen period ----
    function countBy(list, key) {
        const counts = {};
        list.forEach(c => { counts[key(c)] = (counts[key(c)] || 0) + 1; });
        return Object.entries(counts).sort((a, b) => b[1] - a[1]);
    }

    function renderPeriod() {
        const from = dayKey(dayAgo(period - 1));
        const list = checkIns.filter(c => c.date >= from);
        const named = countBy(list.filter(c => c.chosen_word), c => c.chosen_word);
        const most = named.length ? named[0][1] : 1;
        $('summary').textContent = `${list.length} check-in${list.length === 1 ? '' : 's'}, ${named.length} different word${named.length === 1 ? '' : 's'}.`;
        $('words').innerHTML = named.length
            ? named.map(([word, n]) => `<button type="button" data-word="${escapeHTML(word)}" aria-label="${escapeHTML(word)}, ${n} time${n === 1 ? '' : 's'}" style="--size: ${(n / most).toFixed(2)}">${escapeHTML(word)}</button>`).join('')
            : '<p class="small">After a check-in, pick the word that fits best. Your words will show up here.</p>';
        $('mix').innerHTML = countBy(list, familyOf).map(([family, n]) =>
            `<button type="button" class="mood-${family}" data-family="${family}" style="--share: ${n}"><span>${FAMILY_NAMES[family]}</span> <b>${Math.round(n / list.length * 100)}%</b></button>`).join('');
        highlight();
        return list;
    }

    // ---- What the server works out from the same history ----
    function matchLine(label, match) {
        if (!match || !match.compared) return '';
        return `<li>${label} matched your word in <strong>${match.matched} of ${match.compared}</strong> check-ins.</li>`;
    }

    function helpedText(score) {
        return score >= 0.75 ? 'Helped' : score >= 0.4 ? 'Helped a little' : 'Didn’t help much';
    }

    function renderDetails(data) {
        const sa = data.self_awareness || {};
        const helpful = sa.helpful_actions || [];
        $('helps').innerHTML = helpful.length
            ? `<ul class="notes">${helpful.map(a => `<li>${escapeHTML(a.action)} <span class="small">${helpedText(a.helped)}, tried ${a.tried} time${a.tried === 1 ? '' : 's'}</span></li>`).join('')}</ul>`
            : '<p class="small">Open an action after a check-in and say whether it helped. Your best ones will show up here.</p>';
        const matches = matchLine('Your face', sa.face_match) + matchLine('Your voice', sa.voice_match);
        $('matches').innerHTML = matches
            ? `<ul class="notes">${matches}</ul><p class="small">A mismatch isn’t a mistake. It’s a cue to notice feelings you might not be putting into words.</p>`
            : '<p class="small">Add your voice or face to a check-in to see how often they match the word you choose.</p>';
        $('insights').innerHTML = (data.insights || []).map(item =>
            `<li><span class="small">${INSIGHT_TITLES[item.type] || 'Pattern'}</span>${escapeHTML(item.text)}</li>`).join('')
            || '<li class="small">Nothing yet. Patterns show up after a few check-ins.</li>';
        $('ideas').innerHTML = (data.recommendations || []).map(text => `<li>${escapeHTML(text)}</li>`).join('')
            || '<li class="small">Keep checking in and ideas will show up here.</li>';
    }

    async function loadPeriod(value) {
        period = value;
        document.querySelectorAll('[data-days]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.days) === value)));
        const list = renderPeriod();
        $('periodContent').hidden = !list.length;
        if (!list.length) return;
        const now = new Date();
        const clientTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
        try {
            const response = await fetch('/api/patterns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // The server counts back from today, so 27 days ago is the first of 28.
                body: JSON.stringify({ check_ins: checkIns, days: value - 1, client_time: clientTime })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not load patterns');
            if (period !== value) return;
            renderDetails(data);
            $('details').hidden = false;
            $('detailsError').hidden = true;
        } catch (error) {
            console.error('Error loading patterns:', error);
            $('details').hidden = true;
            $('detailsError').hidden = false;
        }
    }

    function showEmpty() {
        $('patternsContent').hidden = true;
        $('emptyState').hidden = false;
        Shape.live($('emptyShape'), { energy_level: 'moderate', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'laughing' }, { follow: $('patterns'), soft: 2.6 });
    }

    // ---- Wiring ----
    $('days').addEventListener('click', (event) => {
        const day = event.target.closest('[data-i]');
        if (!day) return;
        stopPlaying();
        pick(Number(day.dataset.i));
    });
    $('days').addEventListener('pointerover', (event) => {
        const day = event.target.closest('[data-i]');
        if (day && event.pointerType === 'mouse' && !playing) pick(Number(day.dataset.i));
    });
    $('playMonth').addEventListener('click', playMonth);
    document.querySelectorAll('[data-days]').forEach(b => b.addEventListener('click', () => loadPeriod(Number(b.dataset.days))));

    // Point at a word or colour to try it; click to keep it on.
    let kept = null;
    const testFor = (b) => b.dataset.word ? (c) => c.chosen_word === b.dataset.word : (c) => familyOf(c) === b.dataset.family;
    [$('words'), $('mix')].forEach(box => {
        box.addEventListener('pointerover', (event) => {
            const b = event.target.closest('button');
            if (b && event.pointerType === 'mouse') highlight(testFor(b));
        });
        box.addEventListener('pointerleave', () => highlight(kept && kept.isConnected ? testFor(kept) : null));
        box.addEventListener('click', (event) => {
            const b = event.target.closest('button');
            if (!b) return;
            const on = b !== kept;
            document.querySelectorAll('#words button, #mix button').forEach(x => x.setAttribute('aria-pressed', String(on && x === b)));
            kept = on ? b : null;
            highlight(on ? testFor(b) : null);
        });
    });

    $('deleteHistory').addEventListener('click', () => {
        $('deleteError').textContent = '';
        $('deleteSheet').showModal();
    });
    $('confirmDelete').addEventListener('click', async () => {
        try {
            await window.MoodLensAccount.deleteHistory();
        } catch (error) {
            console.error('Could not delete history:', error);
            $('deleteError').textContent = 'Couldn’t reach your account, so nothing was deleted. Check your connection and try again.';
            return;
        }
        $('deleteSheet').close();
        stopPlaying();
        showEmpty();
    });

    function show() {
        const signedIn = Boolean(window.MoodLensStore.account());
        if (signedIn) $('storedWhere').textContent = 'Your check-in history is saved to your account, with a copy in this browser.';
        $('deleteWhere').textContent = signedIn ? 'your account and this browser' : 'this browser';
        if (playing) stopPlaying();
        checkIns = readHistory();
        if (!checkIns.length) {
            showEmpty();
            return;
        }
        $('emptyState').hidden = true;
        $('patternsContent').hidden = false;
        renderDays();
        picked = -1;
        const latest = days.findLastIndex(d => d.list.length);
        $('playMonth').hidden = latest < 0;
        if (latest >= 0) {
            pickedShape = pickedShape || Shape.live($('pickedShape'), days[latest].list[0].user_responses, { follow: $('patterns') });
            pick(latest);
        } else {
            $('pickedDate').textContent = 'No check-ins in the last four weeks.';
        }
        loadPeriod(period);
    }

    show();
    if (location.hash === '#delete') $('delete').scrollIntoView();
    // Signed in: the account may have check-ins from another device.
    let shown = JSON.stringify(checkIns);
    window.addEventListener('moodlens:account', () => {
        const now = JSON.stringify(readHistory());
        if (now === shown) return;
        shown = now;
        show();
    });
})();
