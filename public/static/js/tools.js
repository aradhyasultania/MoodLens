// Tools page: the breathing pacer, the grounding cards and the guide sheets.

(function () {
    const $ = (id) => document.getElementById(id);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---- Breathing: the shape grows, holds and settles ----
    const BREATH = [
        { word: 'Breathe in', size: 1.12, seconds: 4 },
        { word: 'Hold', size: 1.12, seconds: 4 },
        { word: 'Breathe out', size: 0.72, seconds: 6 }
    ];
    const ROUNDS = 13; // 13 breaths of 14 seconds is about three minutes
    const shape = window.MoodLensShape.live($('paceShape'),
        { energy_level: 'moderate', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'laughing' },
        { follow: $('breathe') });
    let timer = 0;
    let breathing = false;

    function resize(size, seconds) {
        if (still) return;
        $('paceShape').style.transitionDuration = `${seconds}s`;
        $('paceShape').style.transform = `scale(${size})`;
    }

    function stop(word) {
        breathing = false;
        clearTimeout(timer);
        $('breatheButton').textContent = 'Start breathing';
        $('paceWord').textContent = word;
        resize(0.72, 0.8);
    }

    function beat(i) {
        if (i === ROUNDS * BREATH.length) return stop('Done');
        const { word, size, seconds } = BREATH[i % BREATH.length];
        $('paceWord').textContent = word;
        resize(size, seconds);
        timer = setTimeout(() => beat(i + 1), seconds * 1000);
    }

    $('breatheButton').addEventListener('click', () => {
        if (breathing) return stop('Ready');
        breathing = true;
        $('breatheButton').textContent = 'Stop';
        shape.pulse(1);
        beat(0);
    });

    // ---- Grounding ----
    $('ground').addEventListener('click', (event) => {
        const card = event.target.closest('button');
        if (!card) return;
        card.setAttribute('aria-pressed', String(card.getAttribute('aria-pressed') !== 'true'));
        const left = $('ground').querySelectorAll('[aria-pressed="false"]').length;
        $('groundDone').textContent = left ? '' : 'Take one deep breath. You’re here.';
    });

    // ---- Guides ----
    document.querySelectorAll('[data-sheet]').forEach(row => {
        row.addEventListener('click', () => $(row.dataset.sheet).showModal());
    });
    document.querySelectorAll('.tool-sheet').forEach(sheet => {
        sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
    });
})();
