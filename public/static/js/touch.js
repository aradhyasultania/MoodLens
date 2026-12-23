// Where the pointer meets a button, so its colour can bloom from there (see
// "How things respond" in moodlens.css).

(function () {
    // Only Chrome, Edge and their relatives have userAgentData. Other browsers can say
    // they support this and still paint the words away.
    if (navigator.userAgentData && CSS.supports('background-clip', 'text')) document.documentElement.classList.add('inks');

    const LAYERS = [['--ink-r', '--x', '--y'], ['--tint-r', '--tx', '--ty']];

    function mark(event) {
        const el = event.target.closest && event.target.closest('button, .btn');
        if (!el || (event.relatedTarget && el.contains(event.relatedTarget))) return;
        const box = el.getBoundingClientRect();
        // From the keyboard there is no pointer, so it starts in the middle. A fast
        // pointer is already far away when it leaves; keep the spot on the button.
        const keyed = event.type === 'click';
        const x = keyed ? box.left + box.width / 2 : Math.min(Math.max(event.clientX, box.left), box.right);
        const y = keyed ? box.top + box.height / 2 : Math.min(Math.max(event.clientY, box.top), box.bottom);
        const reach = Math.ceil(Math.hypot(box.width, box.height)) + 8;
        const now = getComputedStyle(el);
        // A word card's lines are coloured one by one, each from its own corner.
        const parts = [el, ...(el.classList.contains('word-chip') ? el.children : [])];
        LAYERS.forEach(([size, left, top]) => {
            // Colour that's still spreading or shrinking stays where it started.
            // Moving its centre would drag it along with the pointer.
            const r = parseFloat(now.getPropertyValue(size)) || 0;
            const covered = r >= reach - 8;
            if (!covered && (r > 0 || event.type === 'pointerout')) return;
            for (const part of parts) {
                const at = part.getBoundingClientRect();
                part.style.setProperty(left, `${Math.round(x - at.left)}px`);
                part.style.setProperty(top, `${Math.round(y - at.top)}px`);
            }
        });
        el.style.setProperty('--reach', `${reach}px`);
    }

    ['pointerover', 'pointerout', 'pointerdown'].forEach(type => document.addEventListener(type, mark, { passive: true }));
    document.addEventListener('click', event => { if (event.detail === 0) mark(event); }, true);
    // iPhones only show the pressed state when the page listens for touches.
    document.addEventListener('touchstart', () => {}, { passive: true });
})();
