// Welcome page: the focus ring, the four steps, the word bands and the
// sample month.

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

    const heroShape = Shape.live($('heroShape'), FEELINGS[0].shape, { follow: hero, soft: 5.7 });

    // Keep "I'm ..." on one line: longer words are set smaller.
    const line = document.querySelector('.hero-line');
    function fitLine() {
        line.style.fontSize = '';
        const room = line.clientWidth;
        const size = parseFloat(getComputedStyle(line).fontSize);
        if (line.scrollWidth > room) line.style.fontSize = `${Math.floor(size * room / line.scrollWidth * 0.98)}px`;
    }
    window.addEventListener('resize', fitLine);
    document.fonts.ready.then(fitLine);

    function render() {
        const v = Number(ring.value);
        const feeling = FEELINGS[current];
        const now = v < SWAPS[0] ? 0 : v < SWAPS[1] ? 1 : 2;
        const near = Math.max(...SWAPS.map(s => Math.exp(-(((v - s) / 7) ** 2))));
        const blur = 0.035 * (1 - v / 100) + (v < 100 ? 0.09 * near : 0);
        if (now !== stage) heroShape.pulse(now > stage ? 1.6 : -1);
        stage = now;
        if ($('heroWord').textContent !== feeling.words[stage]) {
            $('heroWord').textContent = feeling.words[stage];
            fitLine();
        }
        ring.setAttribute('aria-valuetext', feeling.words[stage]);
        const wide = innerWidth > 860;
        Shape.bloom(hero, feeling.moods[stage], wide ? '74% 42%' : '70% 40%');
        hero.style.setProperty('--word-blur', `${blur.toFixed(4)}em`);
        heroShape.soften((1 - v / 100) * 5.7, 20);
        $('ringScale').style.setProperty('--turn', `${(-v * 2.4).toFixed(1)}px`);
    }

    function hold() {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
    }

    function rack() {
        hold();
        if (still) {
            ring.value = 100;
            render();
            return;
        }
        const start = performance.now();
        const tick = (now) => {
            const p = Math.min(1, Math.max(0, (now - start) / 3400));
            // Rest on each word before moving to the next.
            ring.value = (p - Math.sin(p * Math.PI * 6) / (Math.PI * 6)) * 100;
            render();
            if (p < 1) frame = requestAnimationFrame(tick);
            else if (playing) timer = setTimeout(next, 2400);
        };
        frame = requestAnimationFrame(tick);
    }

    function next() {
        current = (current + 1) % FEELINGS.length;
        heroShape.set(FEELINGS[current].shape);
        rack();
    }

    ring.addEventListener('input', () => {
        // The student has taken over; the tour picks up once they let go.
        hold();
        render();
    });
    ring.addEventListener('change', () => {
        hold();
        if (playing) timer = setTimeout(next, 4000);
    });
    $('nextFeeling').addEventListener('click', next);
    $('pauseHero').addEventListener('click', () => {
        playing = !playing;
        $('pauseHero').textContent = playing ? 'Pause' : 'Play';
        heroShape.pause(!playing);
        if (playing) next();
        else hold();
    });
    $('pauseHero').hidden = still;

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

    // ---- Word bands ----
    const MOOD_SHAPES = {
        anxious: shape('moderate', 'racing', 'tense', 'nothing'), sad: FEELINGS[0].shape,
        frustrated: shape('high', 'stuck', 'tense', 'screaming'), overwhelmed: FEELINGS[1].shape,
        calm: FEELINGS[3].shape, happy: FEELINGS[2].shape,
        neutral: shape('moderate', 'stuck', 'relaxed', 'nothing'), tired: shape('low', 'stuck', 'relaxed', 'crying')
    };
    document.querySelectorAll('.word-band').forEach(band => {
        const holder = band.querySelector('.word-shape');
        holder.innerHTML = Shape.shapeSVG(MOOD_SHAPES[holder.dataset.mood]);
        const words = band.querySelectorAll('.word-line button');
        words.forEach(btn => {
            const show = () => {
                if (btn.getAttribute('aria-pressed') === 'true') return;
                words.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
                const text = btn.textContent;
                band.querySelector('.word-hint').textContent = `${text.charAt(0).toUpperCase()}${text.slice(1)}: ${btn.dataset.hint}`;
            };
            btn.addEventListener('click', show);
            btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
        });
    });

    // ---- Sample month ----
    const DAYS = {
        swamped: ['plum', FEELINGS[1].shape], worried: ['pink', MOOD_SHAPES.anxious], irritated: ['red', MOOD_SHAPES.frustrated],
        homesick: ['blue', FEELINGS[0].shape], drained: ['sky', shape('low', 'stuck', 'neutral', 'nothing')], lonely: ['blue', shape('low', 'flowing', 'tense', 'crying')],
        proud: ['yellow', FEELINGS[2].shape], excited: ['yellow', shape('high', 'racing', 'neutral', 'laughing')],
        settled: ['green', FEELINGS[3].shape], relieved: ['green', shape('low', 'flowing', 'relaxed', 'laughing')],
        bored: ['grey', MOOD_SHAPES.neutral]
    };
    const MONTH = 'homesick,,worried,settled,,proud,drained,,swamped,irritated,,relieved,excited,bored,lonely,swamped,,settled,homesick,,proud,irritated,swamped,,drained,relieved,,swamped'.split(',');
    const grid = $('monthGrid');
    grid.innerHTML = MONTH.map((word, i) => word
        ? `<div class="mood-${DAYS[word][0]}" data-word="${word}">${Shape.shapeSVG(DAYS[word][1])}</div>`
        : `<div class="none"></div>`).join('');
    // The word shows only while a shape is pointed at. A tapped one stays until the next tap.
    function showDay(day) {
        const word = $('monthWord');
        word.textContent = day ? day.dataset.word : '';
        word.classList.remove('refocus');
        if (!day) return;
        void word.offsetWidth;
        word.classList.add('refocus');
    }
    grid.addEventListener('pointerover', (event) => showDay(event.target.closest('[data-word]')));
    grid.addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') showDay(null); });
    document.addEventListener('pointerdown', (event) => { if (!grid.contains(event.target)) showDay(null); });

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
