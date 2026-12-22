// The feeling shape: the four check-in answers drawn as one outline.
//
//   energy_level  -> how big it is and how many points it has
//   thoughts      -> racing = restless and uneven, flowing = even, stuck = boxed in
//   physical      -> tense = straight, cut edges, neutral = soft, relaxed = round
//   feeling_like  -> crying = sinks, screaming = bursts out to one side,
//                    laughing = scalloped, nothing = hollow
//
// The points stay short on purpose: long ones all round make a starburst that
// reads as a logo, not a feeling.
//
// The same answers always draw the same shape, so a day on the Patterns page
// looks like the shape the student saw during that check-in.

(function (root) {
    const STEPS = 180;
    const POINTS = { high: 7, moderate: 6, low: 4 };
    const SIZE = { high: 40, moderate: 36, low: 31 };
    const PACE = { high: 1.5, moderate: 0.8, low: 0.35 };
    const DEPTH = { tense: 0.12, neutral: 0.11, relaxed: 0.08 };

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
        depth *= 1 + 0.2 * Math.sin(s * pace * 1.7);
        const kind = a.feeling_like === 'laughing' ? 'scallop' : a.physical === 'tense' ? 'sharp' : 'round';

        const result = [];
        for (let i = 0; i < STEPS; i++) {
            const t = (i / STEPS) * Math.PI * 2;
            let r = 1 + depth * wave(t * points - Math.PI / 2 - turn, kind);
            if (a.thoughts === 'racing') r += 0.07 * Math.sin(t * 3 + 1 + s * 1.9) + 0.05 * Math.sin(t * 5 + 2.4 - s * 2.6);
            if (a.feeling_like === 'screaming') r += 0.55 * Math.pow(Math.max(0, Math.cos(t + 0.8)), 4) - 0.08;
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
    // the cursor, swells when pulsed and softens on request. Off screen, or with
    // reduced motion on, it holds still.
    //
    // It draws on a canvas instead of using a CSS blur: blurring a large shape
    // that also moves makes the browser redo the whole area on every frame. A
    // soft shape has no fine detail, so it is drawn small and scaled up.
    const MARGIN = 25; // room around the 100 x 100 box for soft edges

    function live(holder, answers, options) {
        const opts = options || {};
        const canvas = document.createElement('canvas');
        canvas.className = 'shape-live';
        canvas.setAttribute('aria-hidden', 'true');
        holder.replaceChildren(canvas);
        const ctx = canvas.getContext('2d');
        let target = answers;
        let points = outline(answers);
        let soft = opts.soft || 0;
        let softTo = soft;
        let softPace = 8;
        let lean = { angle: 0, pull: 0 };
        let pull = 0;
        let swell = 0;
        let speed = 0;
        let last = 0;
        let clock = Math.random() * 20;
        let visible = false;
        let paused = false;
        let frame = 0;
        let width = 0;

        function draw() {
            if (!width) return;
            const full = width * Math.min(2, window.devicePixelRatio || 1) / 100;
            // Halve the resolution for as long as the soft edge still covers it.
            let unit = full;
            while (soft * unit > 10) unit /= 2;
            const side = Math.round((100 + MARGIN * 2) * unit);
            if (canvas.width !== side) canvas.width = canvas.height = side;
            else ctx.clearRect(0, 0, side, side);

            const scale = unit * (1 + swell);
            const at = (v) => (50 + MARGIN) * unit + (v - 50) * scale;
            // A canvas shadow is a blur every browser supports. The shape itself
            // is drawn off to the side so only its soft shadow shows.
            const blurred = soft * unit > 0.3;
            const aside = blurred ? side * 2 : 0;
            const colour = getComputedStyle(holder).color;
            ctx.shadowColor = colour;
            ctx.shadowBlur = blurred ? soft * unit * 2 : 0;
            ctx.shadowOffsetX = aside;
            ctx.beginPath();
            points.forEach(([x, y]) => ctx.lineTo(at(x) - aside, at(y)));
            ctx.closePath();
            if (isHollow(target)) {
                ctx.lineWidth = 8 * scale;
                ctx.lineJoin = 'round';
                ctx.strokeStyle = colour;
                ctx.stroke();
            } else {
                ctx.fillStyle = colour;
                ctx.fill();
            }
        }

        function tick(now) {
            const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
            last = now;
            clock += dt;
            const ease = 1 - Math.exp(-dt * 8);
            lean.pull += (pull - lean.pull) * ease;
            speed += (-swell * 120 - speed * 9) * dt;
            swell += speed * dt;
            soft += (softTo - soft) * (1 - Math.exp(-dt * softPace));
            const to = outline(target, clock, lean);
            points = points.map(([x, y], i) => [x + (to[i][0] - x) * ease, y + (to[i][1] - y) * ease]);
            draw();
            frame = visible && !paused ? requestAnimationFrame(tick) : 0;
        }
        function wake() {
            if (!frame && visible && !paused && !still()) {
                last = performance.now();
                frame = requestAnimationFrame(tick);
            }
        }
        function settle() {
            if (!still() && !paused) return;
            points = outline(target);
            soft = softTo;
            draw();
        }
        new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            wake();
        }).observe(holder);
        new ResizeObserver(([entry]) => {
            width = entry.contentRect.width;
            draw();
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
                settle();
            },
            // How out of focus it is, in units of its 100-wide box; 0 is sharp.
            // `pace` is how quickly it gets there.
            soften(amount, pace) {
                softTo = amount;
                softPace = pace || 8;
                settle();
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
        // A circle that only scales is much cheaper to animate than a clip path.
        const [x, y] = (origin || '50% 50%').split(' ').map(v => parseFloat(v) / 100);
        const { offsetWidth: w, offsetHeight: h } = el;
        const reach = Math.hypot(Math.max(x, 1 - x) * w, Math.max(y, 1 - y) * h);
        layer.style.cssText = `left: ${x * w - reach}px; top: ${y * h - reach}px; width: ${reach * 2}px; height: ${reach * 2}px;`;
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
