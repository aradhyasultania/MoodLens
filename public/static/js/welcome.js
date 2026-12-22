// Welcome page: the focus ring, the scroll scene, the word columns and the
// sample month.

(function () {
    const Shape = window.MoodLensShape;
    const $ = (id) => document.getElementById(id);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shape = (energy_level, thoughts, physical, feeling_like) => ({ energy_level, thoughts, physical, feeling_like });

    // ---- Hero: turning the ring takes a feeling from vague to exact ----
    const FEELINGS = [
        { words: ['fine', 'sad', 'homesick'], moods: ['grey', 'blue', 'blue'], shape: shape('moderate', 'racing', 'neutral', 'crying') },
        { words: ['stressed', 'overwhelmed', 'swamped'], moods: ['grey', 'red', 'red'], shape: shape('high', 'racing', 'tense', 'screaming') },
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

    const heroShape = Shape.live($('heroShape'), FEELINGS[0].shape, { follow: hero });

    function render() {
        const v = Number(ring.value);
        const feeling = FEELINGS[current];
        const now = v < SWAPS[0] ? 0 : v < SWAPS[1] ? 1 : 2;
        const near = Math.max(...SWAPS.map(s => Math.exp(-(((v - s) / 7) ** 2))));
        const blur = 0.035 * (1 - v / 100) + (v < 100 ? 0.09 * near : 0);
        if (now !== stage) heroShape.pulse(now > stage ? 1.6 : -1);
        stage = now;
        $('heroWord').textContent = feeling.words[stage];
        ring.setAttribute('aria-valuetext', feeling.words[stage]);
        const wide = innerWidth > 860;
        Shape.bloom(hero, feeling.moods[stage], wide ? '74% 42%' : '70% 40%');
        hero.style.setProperty('--word-blur', `${blur.toFixed(4)}em`);
        hero.style.setProperty('--soft', `${((1 - v / 100) * 44).toFixed(1)}px`);
        $('ringScale').style.setProperty('--turn', `${(-v * 2.4).toFixed(1)}px`);
    }

    function rack() {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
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

    function setPlaying(value) {
        playing = value;
        $('pauseHero').textContent = value ? 'Pause' : 'Play';
        heroShape.pause(!value);
        if (!value) {
            cancelAnimationFrame(frame);
            clearTimeout(timer);
        }
    }

    ring.addEventListener('input', () => {
        // The student has taken over: stop the tour, keep the shape alive.
        setPlaying(false);
        heroShape.pause(false);
        render();
    });
    $('nextFeeling').addEventListener('click', next);
    $('pauseHero').addEventListener('click', () => {
        const play = !playing;
        setPlaying(play);
        if (play) next();
    });
    $('pauseHero').hidden = still;

    // ---- Statement: each word sharpens as it reaches the reading line ----
    const statement = $('statement');
    statement.innerHTML = statement.textContent.trim().split(/\s+/).map(w => `<span>${w}</span>`).join(' ');
    const saidWords = [...statement.children];

    function readStatement() {
        const box = statement.getBoundingClientRect();
        const p = (innerHeight * 0.82 - box.top) / (box.height + innerHeight * 0.3);
        saidWords.forEach((w, i) => w.classList.toggle('soft', !still && i / saidWords.length > p));
    }
    addEventListener('scroll', readStatement, { passive: true });
    readStatement();

    // ---- Scroll scene: four steps sharpen one shape ----
    const SCENE = [
        shape('high'), shape('high', 'racing'), shape('high', 'racing', 'tense'), FEELINGS[1].shape
    ];
    const scene = $('scene');
    const view = $('sceneView');
    const steps = [...document.querySelectorAll('.scene-steps li')];
    const sceneShape = Shape.live($('sceneShape'), {}, { follow: view });
    let step = -1;

    function onScroll() {
        const box = scene.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight) return;
        const p = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight)));
        const at = Math.min(3, Math.floor(p * 4));
        view.style.setProperty('--soft', at === 3 ? 0 : (38 - p * 40).toFixed(1));
        $('sceneTicks').style.width = `${p * 100}%`;
        if (at === step) return;
        step = at;
        steps.forEach((li, i) => li.classList.toggle('on', i === at));
        sceneShape.set(SCENE[at]);
        sceneShape.pulse(2);
        view.classList.toggle('named', at === 3);
        Shape.bloom(view, at === 3 ? 'red' : 'none', innerWidth > 860 ? '74% 50%' : '50% 28%');
    }
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // ---- Word columns ----
    const MOOD_SHAPES = {
        anxious: shape('moderate', 'racing', 'tense', 'nothing'), sad: FEELINGS[0].shape,
        frustrated: shape('high', 'stuck', 'tense', 'screaming'), overwhelmed: FEELINGS[1].shape,
        calm: FEELINGS[3].shape, happy: FEELINGS[2].shape,
        neutral: shape('moderate', 'stuck', 'relaxed', 'nothing'), tired: shape('low', 'stuck', 'relaxed', 'crying')
    };
    const bands = [...document.querySelectorAll('.word-band')];
    bands.forEach(band => {
        const holder = band.querySelector('.word-shape');
        const live = Shape.live(holder, MOOD_SHAPES[holder.dataset.mood], { follow: band });
        const open = () => {
            if (band.classList.contains('open')) return;
            bands.forEach(b => {
                b.classList.toggle('open', b === band);
                b.querySelector('h3 button').setAttribute('aria-expanded', String(b === band));
            });
            live.pulse(1.5);
        };
        band.addEventListener('click', open);
        band.addEventListener('focusin', open);
        band.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') open(); });

        band.querySelectorAll('.word-line button').forEach(btn => {
            const show = () => {
                if (btn.getAttribute('aria-pressed') === 'true') return;
                band.querySelectorAll('.word-line button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
                const text = btn.textContent;
                band.querySelector('.word-hint').textContent = `${text.charAt(0).toUpperCase()}${text.slice(1)}: ${btn.dataset.hint}.`;
                live.pulse(1);
            };
            btn.addEventListener('click', show);
            btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(); });
        });
    });

    // ---- Sample month ----
    const DAYS = {
        swamped: ['red', FEELINGS[1].shape], worried: ['red', MOOD_SHAPES.anxious], pressured: ['red', MOOD_SHAPES.frustrated],
        homesick: ['blue', FEELINGS[0].shape], drained: ['blue', shape('low', 'stuck', 'neutral', 'nothing')], lonely: ['blue', shape('low', 'flowing', 'tense', 'crying')],
        proud: ['yellow', FEELINGS[2].shape], excited: ['yellow', shape('high', 'racing', 'neutral', 'laughing')],
        settled: ['green', FEELINGS[3].shape], relieved: ['green', shape('low', 'flowing', 'relaxed', 'laughing')],
        bored: ['grey', MOOD_SHAPES.neutral]
    };
    const MONTH = 'homesick,,worried,settled,,proud,drained,,swamped,pressured,,relieved,excited,bored,lonely,swamped,,settled,homesick,,proud,pressured,swamped,,drained,relieved,,swamped'.split(',');
    const grid = $('monthGrid');
    grid.innerHTML = MONTH.map((word, i) => word
        ? `<div class="mood-${DAYS[word][0]}" data-word="${word}" style="--i: ${i}">${Shape.shapeSVG(DAYS[word][1])}</div>`
        : `<div class="none" style="--i: ${i}"></div>`).join('');
    grid.addEventListener('pointerover', (event) => {
        const day = event.target.closest('[data-word]');
        if (!day) return;
        const word = $('monthWord');
        word.textContent = day.dataset.word;
        word.classList.remove('refocus');
        void word.offsetWidth;
        word.classList.add('refocus');
    });
    window.MoodLensSample = { DAYS, MONTH };

    // ---- Closing crowd: five feelings that turn toward the cursor ----
    const crowd = [FEELINGS[0], FEELINGS[1], FEELINGS[2], FEELINGS[3]].map(f => f.shape).concat(MOOD_SHAPES.neutral);
    [...$('crowd').children].forEach((el, i) => {
        const live = Shape.live(el, crowd[i], { follow: $('closing') });
        el.addEventListener('pointerenter', () => live.pulse(3));
    });

    // ---- Headings pull into focus as they arrive ----
    if (!still) {
        const seen = new IntersectionObserver((entries) => entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            entry.target.classList.remove('unfocused');
            seen.unobserve(entry.target);
        }), { threshold: 0.4 });
        document.querySelectorAll('.reveal, .month-grid').forEach(el => {
            el.classList.add('unfocused');
            seen.observe(el);
        });
    }

    render();
    rack();
})();
