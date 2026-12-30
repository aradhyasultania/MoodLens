// The feeling shape: the four check-in answers drawn as a flower whose petals
// ripple out from its centre, one ring after another, like a slow breath.
//
//   energy_level  -> how big it is, how many petals and how many ripples
//   thoughts      -> racing = ripples crowd the edge, flowing = evenly spaced,
//                    stuck = boxed in, foggy = petals blur together
//   physical      -> tense = petals held closed, relaxed = petals open,
//                    heavy = sinks a little
//   feeling_like  -> crying = settles low, screaming = a big full centre,
//                    laughing = deeper petals, staying = a small open centre,
//                    hiding = drawn in, resting = lies flatter, nothing = hollow
//
// Those were the questions until December 2026, and check-ins saved then still
// hold them. Newer answers are drawn with the same features (see LOOKS).
//
// Every shape is balanced left to right, rounded and slow, even for the hardest
// feelings: it should comfort, not alarm. Keep it that way, and never draw long
// points all round, which read as a logo.
//
// The same answers always draw the same shape, so a day on the Patterns page
// looks like the shape the student saw during that check-in.

(function (root) {
    const STEPS = 144;
    const LAYERS = 4;
    const TURN = Math.PI * 2;
    const PETALS = { high: 8, moderate: 6, low: 5 };
    const RIPPLES = { high: 3, moderate: 3, low: 2 };
    const SIZE = { high: 46, moderate: 42, low: 38 };
    const BREATH = { high: 6.5, moderate: 7.5, low: 9 }; // seconds
    const DEPTH = { tense: 0.11, heavy: 0.13, neutral: 0.15, relaxed: 0.19 };
    const CENTRE = { tense: 0.6, heavy: 0.57, neutral: 0.54, relaxed: 0.5 };

    // What each newer answer looks like, in the terms above. A line from the last
    // question is drawn over the overall answer.
    const LOOKS = {
        overall: { good: { physical: 'relaxed' }, okay: { physical: 'neutral' }, bad: { physical: 'tense' }, mixed: { physical: 'neutral' } },
        okay_thought: {
            nothing_wrong: { feeling_like: 'staying' }, normal_day: { thoughts: 'flowing' }, need_rest: { feeling_like: 'resting' },
            bugging: { thoughts: 'racing' }, going_well: { feeling_like: 'laughing' }
        },
        good_thought: {
            looking_forward: { feeling_like: 'laughing', thoughts: 'racing' }, proud: { feeling_like: 'laughing' },
            made_my_day: { feeling_like: 'laughing', thoughts: 'foggy' }, fun: { feeling_like: 'laughing', physical: 'neutral' },
            relaxed: { feeling_like: 'staying' }
        },
        bad_thought: {
            go_wrong: { thoughts: 'racing' }, too_much: { thoughts: 'stuck' }, unfair: { feeling_like: 'screaming' },
            loss: { feeling_like: 'crying' }, exhausted: { feeling_like: 'resting', physical: 'heavy' }, flat: { feeling_like: 'nothing' }
        }
    };

    function drawn(answers) {
        const a = answers || {};
        return Object.assign({}, a, ...Object.keys(LOOKS).map(question => LOOKS[question][a[question]]));
    }

    // A rounded square's radius at angle u, for "stuck" thoughts.
    function box(u) {
        const n = 3.4;
        return 0.93 * Math.pow(Math.pow(Math.abs(Math.cos(u)), n) + Math.pow(Math.abs(Math.sin(u)), n), -1 / n);
    }

    // The rings of the shape in a 100 x 100 box, centre first, each with its
    // points, how solid it is and, when hollow, its line width. Unanswered
    // questions stay neutral. There are always LAYERS rings (unused ones are
    // invisible) so one shape can glide into another.
    // `time` (seconds) sets it breathing. `lean` moves the centre toward the
    // cursor: { x, y }.
    function rings(answers, time, lean) {
        const a = drawn(answers);
        const petals = PETALS[a.energy_level] || 6;
        const ripples = RIPPLES[a.energy_level] || 2;
        const like = a.feeling_like;
        const outer = (SIZE[a.energy_level] || 38) * (like === 'hiding' ? 0.84 : 1);
        const heavy = like === 'crying' ? 1 : a.physical === 'heavy' ? 0.5 : 0;
        const hollow = isHollow(a);
        const centre = (CENTRE[a.physical] || 0.54) + (like === 'screaming' ? 0.05 : like === 'staying' ? -0.08 : 0);
        const depth = (DEPTH[a.physical] || (a.energy_level ? 0.13 : 0.04)) * (like === 'laughing' ? 1.1 : 1) * (a.thoughts === 'foggy' ? 0.6 : 1);
        const pace = TURN / (BREATH[a.energy_level] || 8);

        return Array.from({ length: LAYERS }, (_, i) => {
            const out = Math.pow(Math.min(1, i / ripples), a.thoughts === 'racing' ? 0.75 : 1); // 0 at the centre, 1 at the edge
            const breath = time === undefined ? 0 : Math.sin(time * pace - i * 0.8);
            const size = outer * (centre + (1 - centre) * out) * (1 + 0.032 * breath);
            const deep = depth * (0.55 + 0.45 * out) * (1 + 0.2 * breath);
            const x0 = 50 + (lean ? lean.x * (1 - out) : 0);
            const y0 = 50 + heavy * ((outer - size) * 0.6 + 1) + (lean ? lean.y * (1 - out) : 0);

            const points = [];
            for (let step = 0; step < STEPS; step++) {
                const u = (step / STEPS) * TURN; // from the top, clockwise
                const petal = Math.sqrt(Math.pow(Math.cos(petals * u / 2), 2) + 0.1);
                let r = 1 - deep + deep * petal * 1.25;
                if (a.thoughts === 'stuck') r *= 0.5 + 0.5 * box(u);
                let x = Math.sin(u) * r;
                const y = -Math.cos(u) * r * (like === 'resting' ? 0.84 : 1);
                // Weight drops to the bottom.
                x *= 1 - heavy * (0.21 - 0.15 * (y + 1));
                points.push([x0 + x * size, y0 + y * size]);
            }

            let alpha = i > ripples ? 0 : i ? 0.22 + 0.38 * (1 - out) : 1;
            if (hollow) alpha = i === ripples ? 1 : i === ripples - 1 ? 0.45 : 0;
            return { points, alpha, line: i === ripples ? 5 : 3 };
        });
    }

    function toPath(points) {
        return 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
    }

    function isHollow(answers) {
        return drawn(answers).feeling_like === 'nothing';
    }

    // Markup for one shape. Colour comes from CSS (currentColor).
    function shapeSVG(answers) {
        const hollow = isHollow(answers);
        const paths = rings(answers).filter(ring => ring.alpha).reverse().map(({ points, alpha, line }) =>
            `<path d="${toPath(points)}" opacity="${alpha.toFixed(2)}"${hollow ? ` stroke-width="${line}"` : ''}/>`);
        return `<svg class="shape${hollow ? ' hollow' : ''}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${paths.join('')}</svg>`;
    }

    const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Put a living shape in `holder`. It glides to new answers, its centre
    // drifts toward the cursor, it swells when pulsed and softens on request. Off screen, or with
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
        let layers = rings(answers);
        let soft = opts.soft || 0;
        let softTo = soft;
        let softPace = 8;
        const lean = { x: 0, y: 0 };
        let leanTo = { x: 0, y: 0 };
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
            ctx.fillStyle = ctx.strokeStyle = colour;
            ctx.lineJoin = 'round';
            for (let i = layers.length - 1; i >= 0; i--) {
                const { points, alpha, line } = layers[i];
                if (alpha < 0.01) continue;
                ctx.globalAlpha = alpha;
                ctx.beginPath();
                points.forEach(([x, y]) => ctx.lineTo(at(x) - aside, at(y)));
                ctx.closePath();
                if (isHollow(target)) {
                    ctx.lineWidth = line * scale;
                    ctx.stroke();
                } else {
                    ctx.fill();
                }
            }
            ctx.globalAlpha = 1;
        }

        function tick(now) {
            const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
            last = now;
            clock += dt;
            const ease = 1 - Math.exp(-dt * 8);
            lean.x += (leanTo.x - lean.x) * ease;
            lean.y += (leanTo.y - lean.y) * ease;
            speed += (-swell * 60 - speed * 12) * dt;
            swell += speed * dt;
            soft += (softTo - soft) * (1 - Math.exp(-dt * softPace));
            const to = rings(target, clock, lean);
            const morph = 1 - Math.exp(-dt * (opts.pace || 8));
            layers = layers.map(({ points, alpha }, i) => ({
                points: points.map(([x, y], n) => [x + (to[i].points[n][0] - x) * morph, y + (to[i].points[n][1] - y) * morph]),
                alpha: alpha + (to[i].alpha - alpha) * morph,
                line: to[i].line
            }));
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
            layers = rings(target);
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
                const reach = 5 / Math.max(box.width * 0.6, Math.hypot(dx, dy));
                leanTo = { x: dx * reach, y: dy * reach };
            });
            opts.follow.addEventListener('pointerleave', () => { leanTo = { x: 0, y: 0 }; });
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
            // One slow breath out and back.
            swell() {
                speed += 3;
                if (!still()) holder.animate([{ scale: 1 }, { scale: 1.16, offset: 0.35 }, { scale: 1 }], { duration: 1400, easing: 'cubic-bezier(.3, .6, .3, 1)' });
            },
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

    const api = { shapeSVG, live, bloom };
    root.MoodLensShape = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
