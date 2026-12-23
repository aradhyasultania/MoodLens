// Where the pointer meets a button, so its colour can bloom from there (see
// "How things respond" in moodlens.css).

(function () {
    const PARTS = 'button, .btn';

    function mark(event) {
        const el = event.target.closest && event.target.closest(PARTS);
        if (!el || (event.relatedTarget && el.contains(event.relatedTarget))) return;
        const box = el.getBoundingClientRect();
        el.style.setProperty('--x', `${Math.round(event.clientX - box.left)}px`);
        el.style.setProperty('--y', `${Math.round(event.clientY - box.top)}px`);
    }

    ['pointerover', 'pointerout', 'pointerdown'].forEach(type => document.addEventListener(type, mark, { passive: true }));
    // iPhones only show the pressed state when the page listens for touches.
    document.addEventListener('touchstart', () => {}, { passive: true });
})();
