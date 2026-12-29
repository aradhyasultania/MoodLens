// The check-in page before a check-in starts: two ways in, and the four steps.

(function () {
    const Shape = window.MoodLensShape;

    // Pointing at a way in brings its shape to life. The whole card can be pressed.
    document.querySelectorAll('.way').forEach(way => {
        const holder = way.querySelector('.way-shape');
        const soft = Number(holder.dataset.soft);
        const live = Shape.live(holder, soft ? { overall: 'bad', energy_level: 'high' } : { overall: 'good', energy_level: 'moderate' }, { follow: way, soft });
        way.addEventListener('pointerenter', () => { live.soften(0, 4); live.pulse(1.5); });
        way.addEventListener('pointerleave', () => live.soften(soft, 3));
        way.addEventListener('click', (event) => { if (!event.target.closest('.btn')) way.querySelector('.btn').click(); });
    });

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
})();
