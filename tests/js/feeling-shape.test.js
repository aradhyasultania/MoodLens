const test = require('node:test');
const assert = require('node:assert');
const { shapeSVG } = require('../../public/static/js/feeling-shape.js');

test('check-ins saved with the earlier questions still draw their own shapes', () => {
    const calm = shapeSVG({ energy_level: 'low', thoughts: 'flowing', physical: 'relaxed', feeling_like: 'staying' });
    const sad = shapeSVG({ energy_level: 'low', thoughts: 'stuck', physical: 'heavy', feeling_like: 'crying' });
    assert.notStrictEqual(calm, sad);
    assert.match(shapeSVG({ energy_level: 'low', feeling_like: 'nothing' }), /hollow/);
});

test('each hard line draws a different shape, and "I don’t feel much" is hollow', () => {
    const lines = ['go_wrong', 'too_much', 'unfair', 'loss', 'exhausted', 'flat'];
    const shapes = lines.map(bad_thought => shapeSVG({ overall: 'bad', energy_level: 'low', bad_thought }));
    assert.strictEqual(new Set(shapes).size, lines.length);
    assert.match(shapes[5], /hollow/);
    assert.ok(shapes.every(svg => !svg.includes('NaN')));
});
