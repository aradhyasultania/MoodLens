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
    // ---- Taps ----
    // A quick tap is over before a pressed style can be seen, so a finger gets an
    // answer of its own: the button springs, and where the ink can't run, a light
    // ripple spreads behind the words. The words themselves are never touched.
    const TAPPED = '.btn, .choice, .chip, .word-chip, .option-card, .mood-grid button, .near button, .tile, .day';
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let finger = null;
    document.addEventListener('pointerdown', event => { finger = event.pointerType === 'touch' ? event : null; }, { passive: true });
    document.addEventListener('click', (event) => {
        const el = finger && event.target.closest && event.target.closest(TAPPED);
        // Crisis help stays still.
        if (!el || !el.isConnected || !el.animate || still.matches || el.closest('#helpSheet, .help-panel')) return;
        el.animate({ scale: [0.95, 1.025, 1] }, { duration: 340, easing: 'cubic-bezier(.3, .7, .3, 1)' });
        if (document.documentElement.classList.contains('inks') || el.matches('.quiet, .tile, .day')) return;
        const box = el.getBoundingClientRect();
        const ripple = document.createElement('span');
        ripple.className = 'ripple';
        ripple.setAttribute('aria-hidden', 'true');
        ripple.style.setProperty('--rx', `${finger.clientX - box.left}px`);
        ripple.style.setProperty('--ry', `${finger.clientY - box.top}px`);
        ripple.style.setProperty('--size', `${Math.hypot(box.width, box.height) * 2}px`);
        el.append(ripple);
        setTimeout(() => ripple.remove(), 600);
    });

    // ---- Pull a sheet down to close it ----
    document.addEventListener('pointerdown', (event) => {
        const head = event.pointerType === 'touch' && event.target.closest('.sheet-head');
        const sheet = head && head.closest('dialog.sheet:not(#helpSheet)');
        if (!sheet || event.target.closest('button') || innerWidth >= 640) return;
        const start = { y: event.clientY, at: event.timeStamp };
        let down = 0;
        const move = (e) => {
            down = Math.max(0, e.clientY - start.y);
            sheet.style.translate = `0 ${down}px`;
        };
        const end = (e) => {
            head.removeEventListener('pointermove', move);
            head.removeEventListener('pointerup', end);
            head.removeEventListener('pointercancel', end);
            const flicked = down > 30 && down / (e.timeStamp - start.at) > 0.6;
            const close = e.type === 'pointerup' && (down > 110 || flicked);
            const done = () => {
                sheet.style.translate = '';
                if (close) sheet.querySelector('.sheet-close').click();
            };
            if (still.matches || !sheet.animate) return done();
            sheet.animate({ translate: [`0 ${down}px`, close ? '0 100%' : '0 0'] }, { duration: close ? 180 : 260, easing: 'cubic-bezier(.2, .8, .2, 1)' }).onfinish = done;
        };
        head.setPointerCapture(event.pointerId);
        head.addEventListener('pointermove', move);
        head.addEventListener('pointerup', end);
        head.addEventListener('pointercancel', end);
    });

    // iPhones only show the pressed state when the page listens for touches.
    document.addEventListener('touchstart', () => {}, { passive: true });
})();
