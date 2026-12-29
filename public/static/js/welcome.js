// Home page: the focus ring, the four steps and the four parts.

(function () {
    const Shape = window.MoodLensShape;
    const $ = (id) => document.getElementById(id);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shape = (energy_level, thoughts, physical, feeling_like) => ({ energy_level, thoughts, physical, feeling_like });

    // ---- Someone who has checked in before ----
    let asking = false;
    let thanks = '';
    function welcomeBack() {
        const last = window.MoodLensStore.history().slice(-1)[0];
        const account = window.MoodLensStore.account();
        const name = account && account.name;
        $('welcomeBack').hidden = !last && !name;
        window.MoodLensAsk.askLater($('later'), (answered) => {
            if (answered) thanks = ' Thanks, that’s saved in your patterns.';
            welcomeBack();
            $('startButton').focus({ preventScroll: true });
        });
        // The question already names the last word.
        const named = last && last.chosen_word && $('later').hidden && !thanks;
        $('welcomeBack').textContent = `Welcome back${name ? `, ${name}` : ''}.`
            + (named ? ` Last time, you felt ${last.chosen_word}.` : '') + thanks;
        // A waiting question has the page to itself; the rest comes after it.
        const wasAsking = asking;
        asking = !$('later').hidden;
        $('welcomeStep').classList.toggle('asking', asking);
        if (asking && !wasAsking) showAsking(last);
        if (!asking && wasAsking) {
            $('welcomeStep').classList.add('answered');
            showHero();
        }
    }

    // ---- Hero: turning the ring takes a feeling from vague to exact ----
    const FEELINGS = [
        { words: ['fine', 'sad', 'homesick'], moods: ['grey', 'blue', 'blue'], shape: shape('moderate', 'racing', 'neutral', 'crying') },
        { words: ['stressed', 'overwhelmed', 'swamped'], moods: ['grey', 'plum', 'plum'], shape: shape('high', 'racing', 'tense', 'screaming') },
        { words: ['good', 'happy', 'proud'], moods: ['grey', 'yellow', 'yellow'], shape: shape('high', 'flowing', 'relaxed', 'laughing') },
        { words: ['okay', 'calm', 'relieved'], moods: ['grey', 'green', 'green'], shape: shape('moderate', 'flowing', 'relaxed', 'laughing') }
    ];
    // Ring positions where the word changes; the blur peaks there to cover the swap.
    const SWAPS = [36, 72];
    const hero = $('hero');
    const ring = $('focusRing');
    let current = 0;
    let stage = 0;
    let frame = 0;
    let timer = 0;
    let playing = !still;
    let turning = null; // while the ring turns back for the next feeling

    const heroShape = Shape.live($('heroShape'), FEELINGS[0].shape, { follow: hero, soft: 5.7, pace: 2 });

    // New colour spreads from the middle of the shape.
    let middle = '';
    function findMiddle() {
        const all = hero.getBoundingClientRect();
        const box = $('heroShape').getBoundingClientRect();
        middle = `${((box.left + box.width / 2 - all.left) / all.width * 100).toFixed(1)}% ${((box.top + box.height / 2 - all.top) / all.height * 100).toFixed(1)}%`;
    }

    // Keep "I'm ..." on one line. One size that fits the longest word, so the
    // line doesn't change size as the words do.
    const line = document.querySelector('.hero-line');
    function fitLine() {
        findMiddle();
        line.style.fontSize = '';
        const word = $('heroWord');
        const shown = word.textContent;
        word.textContent = 'overwhelmed';
        const room = line.clientWidth;
        const size = parseFloat(getComputedStyle(line).fontSize);
        if (line.scrollWidth > room) line.style.fontSize = `${Math.floor(size * room / line.scrollWidth * 0.98)}px`;
        word.textContent = shown;
    }
    window.addEventListener('resize', fitLine);
    document.fonts.ready.then(fitLine);

    function render() {
        const v = Number(ring.value);
        const feeling = FEELINGS[current];
        const now = turning ? turning.stage : v < SWAPS[0] ? 0 : v < SWAPS[1] ? 1 : 2;
        // 1 where one word turns into the next: it fades and blurs there, so nothing pops.
        const near = turning ? turning.veil : Math.max(...SWAPS.map(s => Math.exp(-(((v - s) / 10) ** 2))));
        const blur = 0.03 * (1 - v / 100) + 0.06 * near;
        if (now !== stage) heroShape.pulse(now > stage ? 0.5 : -0.4);
        stage = now;
        if ($('heroWord').textContent !== feeling.words[stage]) {
            $('heroWord').textContent = feeling.words[stage];
        }
        ring.setAttribute('aria-valuetext', feeling.words[stage]);
        Shape.bloom(hero, feeling.moods[stage], middle);
        hero.style.setProperty('--word-blur', `${blur.toFixed(4)}em`);
        hero.style.setProperty('--word-shown', (1 - 0.96 * near).toFixed(3));
        heroShape.soften((1 - v / 100) * 5.7, 6);
        $('ringScale').style.setProperty('--turn', `${(-v * 2.4).toFixed(1)}px`);
    }

    function hold() {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        turning = null;
    }

    // Turn the ring there slowly, then do what comes next.
    function glide(to, ms, then, each) {
        const from = Number(ring.value);
        const start = performance.now();
        const tick = (now) => {
            const p = Math.min(1, Math.max(0, (now - start) / ms));
            if (each) each(p);
            ring.value = from + (to - from) * p * p * p * (p * (p * 6 - 15) + 10);
            render();
            if (p < 1) frame = requestAnimationFrame(tick);
            else then();
        };
        frame = requestAnimationFrame(tick);
    }
    const rest = (ms, then) => { timer = setTimeout(then, ms); };

    // One unhurried breath per word: rest on it, then drift to a closer one.
    function rack() {
        hold();
        if (still) {
            ring.value = 100;
            render();
            return;
        }
        rest(1700, () => glide(54, 2600, () => rest(1700, () => glide(100, 2600, () => {
            if (playing) rest(4500, next);
        }))));
    }

    // The last word fades out while the ring turns back, and a new vague one fades in.
    function next(ms = 2600, once = false) {
        hold();
        const shown = stage;
        turning = { stage: shown, veil: 0 };
        glide(0, ms, () => {
            hold();
            render();
            if (playing || once) rack();
        }, (p) => {
            if (p >= 0.5 && !turning.changed) {
                turning.changed = true;
                turning.stage = 0;
                current = (current + 1) % FEELINGS.length;
                heroShape.set(FEELINGS[current].shape);
            }
            turning.veil = Math.sin(p * Math.PI) ** 2;
        });
    }

    ring.addEventListener('input', () => {
        // The student has taken over; the tour picks up once they let go.
        hold();
        render();
    });
    ring.addEventListener('change', () => {
        hold();
        if (playing) rest(4000, next);
    });
    $('nextFeeling').addEventListener('click', () => { if (!turning) next(1300, true); });
    $('pauseHero').addEventListener('click', () => {
        playing = !playing;
        const label = playing ? 'Pause' : 'Play';
        $('pauseHero').setAttribute('aria-label', label);
        $('pauseHero').title = label;
        $('pauseHero').classList.toggle('paused', !playing);
        heroShape.pause(!playing);
        if (playing) return turning || next(1300);
        // Come to rest on a readable word, not between two.
        if (turning) return;
        hold();
        const v = Number(ring.value);
        glide(v < SWAPS[0] ? 0 : v < SWAPS[1] ? 54 : 100, 500, () => {});
    });
    $('pauseHero').hidden = still;

    // ---- A shape for each mood ----
    const MOOD_SHAPES = {
        anxious: shape('moderate', 'racing', 'tense', 'nothing'), sad: FEELINGS[0].shape,
        frustrated: shape('high', 'stuck', 'tense', 'screaming'), overwhelmed: FEELINGS[1].shape,
        calm: FEELINGS[3].shape, happy: FEELINGS[2].shape,
        neutral: shape('moderate', 'stuck', 'relaxed', 'nothing'), tired: shape('low', 'stuck', 'relaxed', 'crying')
    };

    // ---- Four steps: each shape is a little sharper than the last ----
    document.querySelectorAll('.how li').forEach(li => {
        const holder = li.querySelector('.how-shape');
        const live = Shape.live(holder, JSON.parse(holder.dataset.answers), { follow: li, soft: 12 });
        const focus = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            live.soften(Number(holder.dataset.soft), 3);
            focus.disconnect();
        }, { threshold: 0.5 });
        focus.observe(holder);
    });

    // ---- The four parts: each picture is a working piece of what's inside ----
    // The first question. Pointing at an answer shows what it does to the shape; choosing one starts the check-in with it.
    const lead = $('partCheckIn');
    const leadShape = Shape.live(lead.querySelector('.lead-shape'), { overall: 'good' }, { follow: lead, soft: 3.5 });
    const ANSWER_COLOUR = { good: 'yellow', okay: 'green', bad: 'blue', mixed: 'pink', unsure: 'grey' };
    lead.querySelectorAll('.chip').forEach(chip => {
        const show = () => {
            const box = lead.getBoundingClientRect();
            const at = chip.getBoundingClientRect();
            Shape.bloom(lead, ANSWER_COLOUR[chip.dataset.answer], `${at.left + at.width / 2 - box.left}px ${at.top + at.height / 2 - box.top}px`);
            leadShape.set({ overall: chip.dataset.answer });
            leadShape.soften(1, 4);
            leadShape.pulse(1);
        };
        chip.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
        chip.addEventListener('focus', show);
    });

    const words = document.querySelectorAll('.part-words .chip');
    words.forEach(btn => {
        const show = () => {
            if (btn.getAttribute('aria-pressed') === 'true') return;
            words.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
            const text = btn.textContent;
            const [name, meaning, example] = $('wordHint').childNodes;
            name.textContent = `${text.charAt(0).toUpperCase()}${text.slice(1)}:`;
            meaning.textContent = ` ${btn.dataset.hint}. `;
            example.textContent = btn.dataset.example;
        };
        btn.addEventListener('click', show);
        btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
    });

    $('partPatterns').innerHTML = [
        ['M', 'blue', FEELINGS[0].shape], ['T', 'pink', MOOD_SHAPES.anxious], ['W', 'plum', FEELINGS[1].shape], ['T', 'red', MOOD_SHAPES.frustrated],
        ['F', 'yellow', FEELINGS[2].shape], ['S', 'green', FEELINGS[3].shape], ['S', 'yellow', shape('high', 'racing', 'neutral', 'laughing')]
    ].map(([day, colour, answers], i) => `<i class="mood-${colour}" style="--i: ${i}">${Shape.shapeSVG(answers)}<b>${day}</b></i>`).join('');

    // One slow breath when it comes into view, and another whenever it's pointed at.
    const breath = document.querySelector('.part-breath');
    $('partTools').innerHTML = Shape.shapeSVG(FEELINGS[3].shape);
    breath.addEventListener('animationend', (e) => { if (e.target === $('partTools')) breath.classList.remove('breathing'); });
    breath.closest('.part').addEventListener('pointerenter', () => breath.classList.add('breathing'));
    const seen = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        breath.classList.add('breathing');
        seen.disconnect();
    }, { threshold: 1 });
    seen.observe(breath);

    // ---- Closing crowd: five feelings that turn toward the cursor ----
    const crowd = [FEELINGS[0], FEELINGS[1], FEELINGS[2], FEELINGS[3]].map(f => f.shape).concat(MOOD_SHAPES.neutral);
    [...$('crowd').children].forEach((el, i) => {
        const live = Shape.live(el, crowd[i], { follow: $('closing') });
        el.addEventListener('pointerenter', () => live.pulse(3));
    });

    // Behind the question: the colour and shape of the feeling it asks about.
    function showAsking(last) {
        hold();
        const { words, moods } = window.MOODLENS_WORDS;
        const mood = (!last.own_word && words[last.chosen_word] || {}).mood || last.emotion;
        heroShape.set(MOOD_SHAPES[mood]);
        heroShape.soften(0);
        Shape.bloom(hero, moods.find(m => m.mood === mood).colour, '50% 50%');
    }

    function showHero() {
        heroShape.set(FEELINGS[current].shape);
        fitLine();
        render();
        rack();
    }

    window.addEventListener('moodlens:account', welcomeBack);
    welcomeBack();
    if (!asking) showHero();
})();
