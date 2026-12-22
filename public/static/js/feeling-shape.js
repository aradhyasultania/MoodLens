// The feeling shape: the four check-in answers drawn as one outline.
//
//   energy_level  -> how big it is and how many points it has
//   thoughts      -> racing = restless and uneven, flowing = even, stuck = boxed in
//   physical      -> tense = sharp points, neutral = soft, relaxed = round
//   feeling_like  -> crying = sinks, screaming = longer points,
//                    laughing = scalloped, nothing = hollow
//
// The same answers always draw the same shape, so a day on the Patterns page
// looks like the shape the student saw during that check-in.

(function (root) {
    const STEPS = 180;
    const POINTS = { high: 9, moderate: 6, low: 4 };
    const SIZE = { high: 40, moderate: 36, low: 31 };
    const PACE = { high: 1.5, moderate: 0.8, low: 0.35 };
    const DEPTH = { tense: 0.26, neutral: 0.15, relaxed: 0.08 };

    // A rounded square's radius at angle t, for "stuck" thoughts.
    function box(t) {
        const n = 5;
        return Math.pow(Math.pow(Math.abs(Math.cos(t)), n) + Math.pow(Math.abs(Math.sin(t)), n), -1 / n);
    }

    function wave(phase, kind) {
        if (kind === 'sharp') return 1 - 2 * Math.abs(((phase / Math.PI) % 2 + 2) % 2 - 1);
        if (kind === 'scallop') return 2 * Math.abs(Math.sin(phase / 2)) - 1;
        return Math.sin(phase);
    }

    // Points of the outline in a 100 x 100 box. Unanswered questions stay neutral.
    // `time` (seconds) sets it moving: quick when energy is high, restless when
    // thoughts race, nearly still when they are stuck. `lean` pulls one side
    // toward the cursor: { angle, pull }.
    function outline(answers, time, lean) {
        const a = answers || {};
        const s = time || 0;
        const pace = PACE[a.energy_level] || 0.6;
        const turn = a.thoughts === 'stuck' || a.feeling_like === 'crying' ? Math.sin(s * pace) * 0.35 : s * pace;
        const points = POINTS[a.energy_level] || 6;
        const size = SIZE[a.energy_level] || 35;
        let depth = DEPTH[a.physical] || (a.energy_level ? 0.1 : 0.03);
        if (a.feeling_like === 'screaming') depth += 0.1;
        depth *= 1 + 0.2 * Math.sin(s * pace * 1.7);
        const kind = a.feeling_like === 'laughing' ? 'scallop' : a.physical === 'tense' ? 'sharp' : 'round';

        const result = [];
        for (let i = 0; i < STEPS; i++) {
            const t = (i / STEPS) * Math.PI * 2;
            let r = 1 + depth * wave(t * points - Math.PI / 2 - turn, kind);
            if (a.thoughts === 'racing') r += 0.07 * Math.sin(t * 3 + 1 + s * 1.9) + 0.05 * Math.sin(t * 5 + 2.4 - s * 2.6);
            if (a.thoughts === 'stuck') r *= 0.9 * box(t);
            if (lean) r += lean.pull * Math.pow(Math.max(0, Math.cos(t - lean.angle)), 3);
            let x = Math.cos(t) * r * size;
            let y = Math.sin(t) * r * size;
            if (a.feeling_like === 'crying') {
                // Weight drops to the bottom.
                const low = (y / size + 1) / 2;
                x *= 0.72 + 0.42 * low;
                y = y * 0.92 + 4;
            }
            result.push([x, y]);
        }
        // Long points can overshoot the box; scale the whole shape back in.
        const reach = Math.max(...result.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
        const fit = Math.min(1, 46 / reach);
        return result.map(([x, y]) => [50 + x * fit, 50 + y * fit]);
    }

    function toPath(points) {
        return 'M' + points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L') + 'Z';
    }

    function shapePath(answers) {
        return toPath(outline(answers));
    }

    function isHollow(answers) {
        return Boolean(answers && answers.feeling_like === 'nothing');
    }

    // Markup for one shape. Colour comes from CSS (currentColor).
    function shapeSVG(answers) {
        return `<svg class="shape${isHollow(answers) ? ' hollow' : ''}" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${shapePath(answers)}"/></svg>`;
    }

    const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Put a living shape in `holder`. It glides to new answers, leans toward
    // the cursor and swells when pulsed. Off screen, or with reduced motion on,
    // it holds still.
    function live(holder, answers, options) {
        const opts = options || {};
        holder.innerHTML = shapeSVG(answers);
        const svg = holder.firstChild;
        const path = svg.querySelector('path');
        let target = answers;
        let points = outline(answers);
        let lean = { angle: 0, pull: 0 };
        let pull = 0;
        let swell = 0;
        let speed = 0;
        let last = 0;
        let clock = Math.random() * 20;
        let visible = false;
        let paused = false;
        let frame = 0;

        function tick(now) {
            const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
            last = now;
            clock += dt;
            const ease = 1 - Math.exp(-dt * 8);
            lean.pull += (pull - lean.pull) * ease;
            speed += (-swell * 120 - speed * 9) * dt;
            swell += speed * dt;
            const to = outline(target, clock, lean);
            const scale = 1 + swell;
            points = points.map(([x, y], i) => [x + (to[i][0] - x) * ease, y + (to[i][1] - y) * ease]);
            path.setAttribute('d', toPath(points.map(([x, y]) => [50 + (x - 50) * scale, 50 + (y - 50) * scale])));
            frame = visible && !paused ? requestAnimationFrame(tick) : 0;
        }
        function wake() {
            if (!frame && visible && !paused && !still()) {
                last = performance.now();
                frame = requestAnimationFrame(tick);
            }
        }
        new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            wake();
        }).observe(holder);

        if (opts.follow && !still()) {
            opts.follow.addEventListener('pointermove', (event) => {
                const box = holder.getBoundingClientRect();
                const dx = event.clientX - (box.left + box.width / 2);
                const dy = event.clientY - (box.top + box.height / 2);
                lean.angle = Math.atan2(dy, dx);
                pull = 0.34 * Math.min(1, Math.hypot(dx, dy) / (box.width * 0.6));
            });
            opts.follow.addEventListener('pointerleave', () => { pull = 0; });
        }

        return {
            set(next) {
                target = next;
                svg.classList.toggle('hollow', isHollow(next));
                if (still() || paused) {
                    points = outline(next);
                    path.setAttribute('d', toPath(points));
                }
            },
            pulse(strength) { speed += strength || 1.6; },
            pause(value) { paused = value; wake(); }
        };
    }

    // Change an element's mood colour as a circle growing out of its middle.
    function bloom(el, mood, origin) {
        const old = [...el.classList].find(c => c.startsWith('mood-'));
        const next = `mood-${mood}`;
        if (old === next) return;
        if (!el.style.backgroundColor) el.style.backgroundColor = getComputedStyle(el).backgroundColor;
        if (old) el.classList.remove(old);
        el.classList.add(next);
        el._bloom = next;
        if (still()) {
            el.style.backgroundColor = '';
            return;
        }
        const layer = document.createElement('div');
        layer.className = `bloom ${next}`;
        layer.style.setProperty('--from', origin || '50% 50%');
        const layers = el.querySelectorAll(':scope > .bloom');
        if (layers.length) layers[layers.length - 1].after(layer);
        else el.prepend(layer);
        layer.addEventListener('animationend', () => {
            el.style.backgroundColor = el._bloom === next ? '' : getComputedStyle(layer).backgroundColor;
            layer.remove();
        });
    }

    const api = { shapePath, shapeSVG, live, bloom };
    root.MoodLensShape = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
