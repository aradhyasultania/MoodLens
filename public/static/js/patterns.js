// Patterns page: the last four weeks as shapes, read from the student's history.

(function () {
    const DAYS_SHOWN = 28;
    const INSIGHT_TITLES = {
        most_common_emotion: 'Most common feeling',
        time_pattern: 'Time of day',
        recent_trend: 'Recent trend'
    };
    const Shape = window.MoodLensShape;
    const Words = window.MoodLensWords;
    const Insights = window.MoodLensInsights;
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
    const moodOf = (c) => (!c.own_word && WORD_MOODS[c.chosen_word]) || c.emotion;
    const colourOf = (c) => MOOD_COLOUR[moodOf(c)] || 'grey';
    const wordOf = (c) => c.chosen_word || (MOOD_LABELS[c.emotion] || c.emotion).toLowerCase();

    const topicPhrase = (topic) => topic.toLowerCase().replace('roommate', 'your roommate');
    const count = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;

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
            if (!list.length) return `<span class="day none" aria-hidden="true"></span>`;
            const label = `${date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}: ${wordOf(list[0])}`;
            return `<button type="button" class="day mood-${colourOf(list[0])}" data-i="${i}" aria-pressed="false" aria-label="${escapeHTML(label)}">${Shape.shapeSVG(Words.answersFor(list[0]))}</button>`;
        });
        $('days').innerHTML = names.concat(cells).join('');
    }

    function pick(i) {
        if (i === picked) return;
        picked = i;
        const { date, list } = days[i];
        document.querySelectorAll('button.day').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i)));
        Shape.bloom($('picked'), colourOf(list[0]), '50% 45%');
        pickedShape.set(Words.answersFor(list[0]));
        $('pickedDate').textContent = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
        $('pickedWord').textContent = wordOf(list[0]);
        $('pickedAlso').textContent = [
            list[0].topic && `About ${topicPhrase(list[0].topic)}`,
            list.length > 1 && `Earlier that day: ${list.slice(1).map(wordOf).join(', ')}`
        ].filter(Boolean).join('. ');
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

    // ---- One plain sentence about the four weeks ----
    function renderTakeaway() {
        const recent = days.flatMap(d => d.list);
        const moods = countBy(recent, moodOf);
        const top = moods.filter(([, n]) => n === (moods[0] || [])[1]).map(([mood]) => (MOOD_LABELS[mood] || mood).toLowerCase());
        const box = $('takeaway');
        if (recent.length < 3) {
            box.textContent = recent.length
                ? 'A few more check-ins and you’ll see which feelings come up most.'
                : 'No check-ins in the last four weeks. Your next one will show up here.';
        } else if (top.length > 2) {
            box.textContent = `You felt many different things across ${recent.length} check-ins. No one feeling stood out.`;
        } else {
            box.innerHTML = `You felt <strong>${top.map(escapeHTML).join('</strong> and <strong>')}</strong> most often: ${moods[0][1]} ${top.length > 1 ? 'times each in' : 'of'} ${recent.length} check-ins.`;
        }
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
        $('periodEmpty').textContent = list.length ? '' : 'No check-ins in this time.';
        $('summary').textContent = `${list.length} check-in${list.length === 1 ? '' : 's'}, ${named.length} different word${named.length === 1 ? '' : 's'}.`;
        $('words').innerHTML = named.length
            ? named.map(([word, n]) => `<button type="button" data-word="${escapeHTML(word)}" aria-label="${escapeHTML(word)}, ${n} time${n === 1 ? '' : 's'}" style="--size: ${(n / most).toFixed(2)}">${escapeHTML(word)}</button>`).join('')
            : '<p class="small">After a check-in, pick the word that fits best. Your words will show up here.</p>';
        $('mix').innerHTML = countBy(list, moodOf).map(([mood, n], i, all) =>
            `<button type="button" class="mood-${MOOD_COLOUR[mood] || 'grey'}" data-mood="${escapeHTML(mood)}" style="--share: ${(n / all[0][1]).toFixed(3)}"><span>${escapeHTML(MOOD_LABELS[mood] || mood)}</span><i></i><b>${Math.round(n / list.length * 100)}%</b></button>`).join('');
        highlight();
        return list;
    }

    // ---- What it was about, words by week, and whether naming helped ----
    function renderTopics() {
        const recent = days.flatMap(d => [...d.list].reverse()).filter(c => c.topic);
        const topics = countBy(recent, c => c.topic);
        $('topicsNote').textContent = topics.length
            ? 'Choose one to find those days in the calendar.'
            : 'Check-ins ask what it’s mostly about. Your answers will line up here.';
        $('topics').innerHTML = topics.map(([topic, n]) => `
            <button type="button" class="topic" data-topic="${escapeHTML(topic)}" aria-pressed="false">
                <b>${escapeHTML(topic)}</b>
                <span class="topic-shapes">${recent.filter(c => c.topic === topic).map(c => `<i class="mood-${colourOf(c)}">${Shape.shapeSVG(Words.answersFor(c))}</i>`).join('')}</span>
                <span class="visually-hidden">${count(n, 'check-in')}</span>
            </button>`).join('');
    }

    function renderWeeks() {
        $('weeks').innerHTML = [0, 1, 2, 3].map(w => {
            const week = days.slice(w * 7, w * 7 + 7);
            const words = [...new Map(week.flatMap(d => [...d.list].reverse()).filter(c => c.chosen_word).map(c => [c.chosen_word, c])).values()];
            return `<div><div class="week-words">${words.map(c => {
                const card = !c.own_word && (Words.WORDS[c.chosen_word] || {}).card;
                const look = `class="week-word mood-${colourOf(c)}"`;
                return card
                    ? `<button type="button" ${look} data-card="${escapeHTML(c.chosen_word)}">${escapeHTML(c.chosen_word)}</button>`
                    : `<span ${look}>${escapeHTML(c.chosen_word)}</span>`;
            }).join('')}</div>
            <p><b>${words.length}</b> <span class="small">${w === 3 ? 'this week' : week[0].date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></p></div>`;
        }).join('');
    }

    function renderPanels() {
        const lesson = Insights.pickLesson(Words.WORDS, checkIns, Date.now());
        const word = lesson ? lesson.focus : 'anxious';
        $('lessonTitle').textContent = lesson ? `This week: ${lesson.focus} or ${lesson.other}?` : 'Anxious or dread?';
        $('lessonText').textContent = lesson
            ? 'One short lesson, picked from the words you used.'
            : 'One short lesson on two close words. Name a feeling this week and the next one comes from your own words.';
        $('lessonPanel').className = `pt-panel lesson-panel mood-${Words.colourOf(word)}`;
        $('lessonShape').innerHTML = Shape.shapeSVG(Words.answers(Words.WORDS[word].shape));

        const done = window.MoodLensStore.wellbeing();
        const due = Insights.wellbeingDue(checkIns, done, Date.now());
        $('wellbeingText').textContent = done.length
            ? (due ? 'It’s time for the next one.'
                : done.length === 1 ? 'Your first score, out of 100. Next time you’ll see which way it moves.'
                : 'Out of 100. Scores move around, so look at the direction.')
            : 'Five quick questions about the last two weeks. It isn’t a diagnosis.';
        $('scores').innerHTML = done.slice(-5).map(w => `
            <div><span class="small">${w.week ? `Week ${w.week}` : 'Start'}</span><i><b style="width: ${w.score}%"></b></i>${w.score}</div>`).join('')
            + (due && done.length ? '<div class="due"><span class="small">Now</span><i></i>Due</div>' : '');
        $('scores').hidden = !done.length;
        $('wellbeingLink').textContent = done.length && !due ? 'Take it again' : 'Take the check';
    }

    function renderHelped() {
        const answered = checkIns.filter(c => c.naming_helped !== undefined);
        $('namingHelped').hidden = !answered.length;
        $('helpedMix').innerHTML = [['Yes', 1], ['A little', 0.5], ['Not really', 0]].map(([label, value]) => {
            const n = answered.filter(c => c.naming_helped === value).length;
            return n ? `<span style="--share: ${n}" data-value="${value}">${label} ${n}</span>` : '';
        }).join('');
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
            : '<p class="small">Try an action after a check-in and say whether it helped. Your best ones will show up here.</p>';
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

    // Notes and the student's own words never leave the browser.
    function withoutWriting({ note, chosen_word: word, own_word: own, ...rest }) {
        return own ? rest : { ...rest, chosen_word: word };
    }

    function showFromServer(loaded) {
        document.querySelectorAll('.from-server').forEach(el => { el.hidden = !loaded; });
    }

    async function loadPeriod(value) {
        period = value;
        document.querySelectorAll('[data-days]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.days) === value)));
        const list = renderPeriod();
        document.querySelectorAll('.in-period').forEach(el => { el.hidden = !list.length; });
        $('detailsError').hidden = true;
        if (!list.length) return;
        const now = new Date();
        const clientTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
        try {
            const response = await fetch('/api/patterns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // The server counts back from today, so 27 days ago is the first of 28.
                body: JSON.stringify({ check_ins: checkIns.map(withoutWriting), days: value - 1, client_time: clientTime })
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Could not load patterns');
            if (period !== value) return;
            renderDetails(data);
            showFromServer(true);
            $('detailsError').hidden = true;
        } catch (error) {
            console.error('Error loading patterns:', error);
            showFromServer(false);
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
    $('playMonth').addEventListener('click', playMonth);
    document.querySelectorAll('[data-days]').forEach(b => b.addEventListener('click', () => loadPeriod(Number(b.dataset.days))));

    // Point at a word or colour to try it; click to keep it on.
    let kept = null;
    const testFor = (b) => b.dataset.word ? (c) => c.chosen_word === b.dataset.word : (c) => moodOf(c) === b.dataset.mood;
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
            if (on && box === $('words')) showCalendar();
        });
    });

    const showCalendar = () => $('days').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });

    $('topics').addEventListener('click', (event) => {
        const row = event.target.closest('.topic');
        if (!row) return;
        stopPlaying();
        const on = row.getAttribute('aria-pressed') !== 'true';
        document.querySelectorAll('.topic').forEach(t => t.setAttribute('aria-pressed', String(on && t === row)));
        if (!on) return highlight();
        const about = (c) => c.topic === row.dataset.topic;
        // Topics cover all four weeks, whatever period is chosen below.
        document.querySelectorAll('button.day').forEach(b => b.classList.toggle('dim', !days[b.dataset.i].list.some(about)));
        pick(days.findLastIndex(d => d.list.some(about)));
        showCalendar();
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
        renderTakeaway();
        renderTopics();
        renderWeeks();
        renderPanels();
        renderHelped();
        picked = -1;
        const latest = days.findLastIndex(d => d.list.length);
        $('playMonth').hidden = latest < 0;
        if (latest >= 0) {
            pickedShape = pickedShape || Shape.live($('pickedShape'), Words.answersFor(days[latest].list[0]), { follow: $('patterns') });
            pick(latest);
        } else {
            $('pickedDate').textContent = 'No check-ins in the last four weeks.';
        }
        loadPeriod(period);
    }

    show();
    if (location.hash) (document.getElementById(location.hash.slice(1)) || document.body).scrollIntoView();
    // Signed in: the account may have check-ins from another device.
    let shown = JSON.stringify(checkIns);
    window.addEventListener('moodlens:account', () => {
        const now = JSON.stringify(readHistory());
        if (now === shown) return;
        shown = now;
        show();
    });
})();
