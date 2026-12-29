// The check-in page before a check-in starts: two ways in.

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
})();
