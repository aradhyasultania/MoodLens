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
    function outline(answers) {
        const a = answers || {};
        const points = POINTS[a.energy_level] || 6;
        const size = SIZE[a.energy_level] || 35;
        let depth = DEPTH[a.physical] || (a.energy_level ? 0.1 : 0.03);
        if (a.feeling_like === 'screaming') depth += 0.1;
        const kind = a.feeling_like === 'laughing' ? 'scallop' : a.physical === 'tense' ? 'sharp' : 'round';

        const result = [];
        for (let i = 0; i < STEPS; i++) {
            const t = (i / STEPS) * Math.PI * 2;
            let r = 1 + depth * wave(t * points - Math.PI / 2, kind);
            if (a.thoughts === 'racing') r += 0.07 * Math.sin(t * 3 + 1) + 0.05 * Math.sin(t * 5 + 2.4);
            if (a.thoughts === 'stuck') r *= 0.9 * box(t);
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

    // Move an existing shape to new answers.
    function morph(svg, answers, duration) {
        const path = svg.querySelector('path');
        const to = outline(answers);
        const from = svg._points || to;
        svg.classList.toggle('hollow', isHollow(answers));
        cancelAnimationFrame(svg._frame);
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (still || !duration || from === to) {
            svg._points = to;
            path.setAttribute('d', toPath(to));
            return;
        }
        const start = performance.now();
        const tick = (now) => {
            const p = Math.min(1, (now - start) / duration);
            const e = 1 - Math.pow(1 - p, 3);
            svg._points = to.map(([x, y], i) => [
                from[i][0] + (x - from[i][0]) * e,
                from[i][1] + (y - from[i][1]) * e
            ]);
            path.setAttribute('d', toPath(svg._points));
            if (p < 1) svg._frame = requestAnimationFrame(tick);
        };
        svg._frame = requestAnimationFrame(tick);
    }

    const api = { shapePath, shapeSVG, morph };
    root.MoodLensShape = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
