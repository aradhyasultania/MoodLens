// The focus ring on the welcome screen: turning it takes a feeling from a
// vague word to an exact one, which is what a check-in does.

(function () {
    const FEELINGS = [
        { words: ['fine', 'sad', 'homesick'], moods: ['grey', 'blue', 'blue'],
          shape: { energy_level: 'moderate', thoughts: 'racing', physical: 'neutral', feeling_like: 'crying' } },
        { words: ['stressed', 'overwhelmed', 'swamped'], moods: ['grey', 'red', 'red'],
          shape: { energy_level: 'high', thoughts: 'racing', physical: 'tense', feeling_like: 'screaming' } },
        { words: ['good', 'happy', 'proud'], moods: ['grey', 'yellow', 'yellow'],
          shape: { energy_level: 'high', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'laughing' } },
        { words: ['okay', 'calm', 'relieved'], moods: ['grey', 'green', 'green'],
          shape: { energy_level: 'moderate', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'laughing' } }
    ];
    // Ring positions where the word changes; the blur peaks there to cover the swap.
    const SWAPS = [36, 72];

    const hero = document.getElementById('hero');
    const ring = document.getElementById('focusRing');
    const scale = document.getElementById('ringScale');
    const word = document.getElementById('heroWord');
    const holder = document.getElementById('heroShape');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let current = 0;
    let frame = 0;

    holder.innerHTML = window.MoodLensShape.shapeSVG(FEELINGS[0].shape);

    function render() {
        const v = Number(ring.value);
        const feeling = FEELINGS[current];
        const stage = v < SWAPS[0] ? 0 : v < SWAPS[1] ? 1 : 2;
        const near = Math.max(...SWAPS.map(s => Math.exp(-(((v - s) / 7) ** 2))));
        const blur = 0.035 * (1 - v / 100) + 0.09 * near * (v < 100 ? 1 : 0);
        word.textContent = feeling.words[stage];
        ring.setAttribute('aria-valuetext', feeling.words[stage]);
        hero.className = `hero mood-${feeling.moods[stage]}`;
        hero.style.setProperty('--word-blur', `${blur.toFixed(4)}em`);
        hero.style.setProperty('--soft', `${((1 - v / 100) * 44).toFixed(1)}px`);
        scale.style.setProperty('--turn', `${(-v * 2.4).toFixed(1)}px`);
    }

    // Turn the ring from vague to exact.
    function rack(duration) {
        cancelAnimationFrame(frame);
        if (still) {
            ring.value = 100;
            render();
            return;
        }
        const start = performance.now();
        const tick = (now) => {
            const p = Math.min(1, Math.max(0, (now - start) / duration));
            // Rest on each word before moving to the next.
            const eased = p - Math.sin(p * Math.PI * 6) / (Math.PI * 6);
            ring.value = eased * 100;
            render();
            if (p < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
    }

    ring.addEventListener('input', () => {
        cancelAnimationFrame(frame);
        render();
    });

    document.getElementById('nextFeeling').addEventListener('click', () => {
        current = (current + 1) % FEELINGS.length;
        window.MoodLensShape.morph(holder.firstChild, FEELINGS[current].shape, 0);
        rack(2600);
    });

    document.querySelectorAll('.how-shape').forEach(el => {
        el.innerHTML = window.MoodLensShape.shapeSVG(JSON.parse(el.dataset.answers));
        el.style.setProperty('--soft', `${el.dataset.soft}px`);
    });

    document.querySelectorAll('.word-line button').forEach(btn => {
        btn.addEventListener('click', () => {
            const band = btn.closest('.word-band');
            band.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
            const text = btn.textContent;
            band.querySelector('.word-hint').textContent =
                `${text.charAt(0).toUpperCase()}${text.slice(1)}: ${btn.dataset.hint}.`;
        });
    });

    render();
    rack(3200);
})();
