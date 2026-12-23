// Where an answer was tapped, so its ink can fill from there (see "How things
// respond" in moodlens.css).

(function () {
    document.addEventListener('pointerdown', event => {
        const el = event.target.closest('.choice, .chip, .word-chip');
        if (!el) return;
        const box = el.getBoundingClientRect();
        el.style.setProperty('--x', `${Math.round(event.clientX - box.left)}px`);
        el.style.setProperty('--y', `${Math.round(event.clientY - box.top)}px`);
    }, { passive: true });
    // iPhones only show the pressed state when the page listens for touches.
    document.addEventListener('touchstart', () => {}, { passive: true });
})();
