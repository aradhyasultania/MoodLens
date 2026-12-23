// Where the pointer meets a button, so its colour can bloom from there (see
// "How things respond" in moodlens.css).

(function () {
    function mark(event) {
        const el = event.target.closest && event.target.closest('button, .btn');
        if (!el || (event.relatedTarget && el.contains(event.relatedTarget))) return;
        const box = el.getBoundingClientRect();
        // From the keyboard there is no pointer, so it starts in the middle.
        const keyed = event.type === 'click';
        // A fast pointer is already far away when it leaves; keep the spot on the
        // button, or the colour wouldn't cover it.
        const x = keyed ? box.left + box.width / 2 : Math.min(Math.max(event.clientX, box.left), box.right);
        const y = keyed ? box.top + box.height / 2 : Math.min(Math.max(event.clientY, box.top), box.bottom);
        el.style.setProperty('--reach', `${Math.ceil(Math.hypot(box.width, box.height)) + 8}px`);
        // A word card's lines are coloured one by one, each from its own corner.
        const lines = el.classList.contains('word-chip') ? el.children : [];
        for (const part of [el, ...lines]) {
            const at = part.getBoundingClientRect();
            part.style.setProperty('--x', `${Math.round(x - at.left)}px`);
            part.style.setProperty('--y', `${Math.round(y - at.top)}px`);
        }
    }

    ['pointerover', 'pointerout', 'pointerdown'].forEach(type => document.addEventListener(type, mark, { passive: true }));
    document.addEventListener('click', event => { if (event.detail === 0) mark(event); }, true);
    // iPhones only show the pressed state when the page listens for touches.
    document.addEventListener('touchstart', () => {}, { passive: true });
})();
