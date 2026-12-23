// Wellbeing check: the WHO-5 Well-Being Index (WHO, 1998), one question at a time.

(function () {
    const { still, $, escapeHTML, refocus, panel } = window.MoodLensWords;
    const { score, weekOf, LOW_SCORE } = window.MoodLensInsights;
    const Store = window.MoodLensStore;
    const QUESTIONS = [
        'I have felt cheerful and in good spirits',
        'I have felt calm and relaxed',
        'I have felt active and vigorous',
        'I woke up feeling fresh and rested',
        'My daily life has been filled with things that interest me'
    ];
    // Worth 5 points down to 0.
    const OPTIONS = ['All of the time', 'Most of the time', 'More than half of the time', 'Less than half of the time', 'Some of the time', 'At no time'];
    // One shape per point, from sunk to open.
    const SHAPES = ['lsn-', 'lfn-', 'mfn-', 'mfr-', 'hfr-', 'hfrl'];
    const lens = panel($('#lens'));
    const sizeFor = (points) => 0.75 + points * 0.05;
    let given = [];

    function step(html) {
        const box = $('#step');
        box.innerHTML = html;
        refocus(box);
        box.focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }

    function ask() {
        const n = given.length;
        const average = n ? score(given) / 4 / n : 2;
        step(`
            <p class="step-count">Question ${n + 1} of ${QUESTIONS.length}, about the last two weeks</p>
            <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="width: ${n * 20}%"></div></div>
            <h1 class="prompt" id="question">${QUESTIONS[n]}</h1>
            <div class="choices" role="radiogroup" aria-labelledby="question">${OPTIONS.map((o, i) => `<button type="button" class="choice" role="radio" aria-checked="false" data-points="${5 - i}">${o}</button>`).join('')}</div>
            <div class="buttons">${n ? '<button type="button" class="btn quiet" id="back">Back</button>' : '<a class="btn quiet" href="/history">Not now</a>'}</div>`);
        requestAnimationFrame(() => requestAnimationFrame(() => { $('.progress-fill').style.width = `${(n + 1) * 20}%`; }));
        lens.show({ shape: SHAPES[Math.round(average)], family: 'none', soft: 7 - n * 1.3, word: '', note: 'Your answers shape this. It isn’t a grade.' });
        lens.size(sizeFor(average));

        const choices = $('.choices');
        let answered = false;
        choices.addEventListener('click', (event) => {
            const choice = event.target.closest('.choice');
            if (!choice || answered) return;
            answered = true;
            choice.setAttribute('aria-checked', 'true');
            given.push(Number(choice.dataset.points));
            // A beat, so the choice is visible.
            setTimeout(() => given.length < QUESTIONS.length ? ask() : finish(), still ? 0 : 320);
        });
        choices.addEventListener('pointerover', (event) => {
            const choice = event.target.closest('.choice');
            if (!choice || answered) return;
            lens.show({ shape: SHAPES[choice.dataset.points] });
            lens.size(sizeFor(Number(choice.dataset.points)));
        });
        if (n) $('#back').addEventListener('click', () => { given.pop(); ask(); });
    }

    function finish() {
        const total = score(given);
        const week = weekOf(Store.history(), Date.now());
        // Taking it again in the same week replaces that week's score.
        const before = Store.wellbeing().filter(w => w.week !== week);
        Store.setItem(Store.WELLBEING_KEY, JSON.stringify([...before, { at: new Date().toISOString(), week, score: total }]));

        const last = before[before.length - 1];
        const change = last ? total - last.score : 0;
        const low = total <= LOW_SCORE;
        const title = low ? 'These two weeks sound hard.'
            : !last ? 'That’s your starting point.'
            : change >= 10 ? 'Up from last time.' : change <= -10 ? 'Lower than last time.' : 'About the same as last time.';
        const campus = Store.settings().campus;
        step(`
            <h1 class="prompt">${title}</h1>
            <p class="lead">${low
                ? 'A score this low is a good reason to talk to someone, even if you’re not sure it’s “bad enough”. It isn’t a diagnosis.'
                : `${last ? `You were at ${last.score} last time. ` : ''}This is a short check, not a diagnosis, and scores move around.`}</p>
            ${low ? `<div class="help-panel"><h2>Talk to someone</h2><div class="help-actions">
                ${campus ? `<a class="btn help" href="tel:${escapeHTML(campus)}">Call campus counseling</a>` : ''}
                <button type="button" class="btn${campus ? '' : ' help'}" data-help>See all support</button>
                ${campus ? '' : '<a class="btn" href="/account#campus">Add campus counseling</a>'}</div></div>` : ''}
            <div class="buttons"><a class="btn${low ? '' : ' primary'}" href="/history#wellbeing">See it in Patterns</a></div>
            <p class="small source">WHO-5 Well-Being Index, World Health Organization, 1998.</p>`);
        lens.show({ shape: SHAPES[Math.round(total / 20)], family: low ? 'blue' : total <= 50 ? 'grey' : 'green', soft: 0, word: String(total), note: 'out of 100' });
        lens.size(sizeFor(total / 20));
    }

    ask();
})();
