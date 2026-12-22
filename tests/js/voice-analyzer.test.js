// Run with: node --test tests/js
const test = require('node:test');
const assert = require('node:assert');
const voice = require('../../public/static/js/voice-analyzer.js');

// Synthetic "speech": a 150 Hz harmonic tone, pulsed into syllables at
// `rate` per second, with a silent pause in the middle.
function synth({ sampleRate = 48000, seconds = 4, pitch = 150, rate = 4, pauseAt = [1.8, 2.3], amp = 0.3 }) {
    const out = new Float32Array(sampleRate * seconds);
    for (let i = 0; i < out.length; i++) {
        const t = i / sampleRate;
        if (t < 0.2 || t > seconds - 0.2 || (t > pauseAt[0] && t < pauseAt[1])) continue;
        const envelope = 0.5 - 0.5 * Math.cos(2 * Math.PI * rate * t);
        let v = 0;
        for (let h = 1; h <= 5; h++) v += Math.sin(2 * Math.PI * pitch * h * t) / h;
        out[i] = amp * envelope * v / 2;
    }
    return out;
}

test('estimates pitch, pace and pauses of synthetic speech', () => {
    const f = voice.extractFeatures(synth({}), 48000);
    assert.ok(f, 'features extracted');
    assert.ok(Math.abs(f.pitch_hz - 150) < 10, `pitch ${f.pitch_hz}`);
    assert.ok(f.pitch_variability_st < 1, `steady pitch should be flat: ${f.pitch_variability_st}`);
    assert.ok(f.syllable_rate > 2.5 && f.syllable_rate < 5.5, `rate ${f.syllable_rate}`);
    assert.ok(f.pause_ratio > 0.05, `pause ratio ${f.pause_ratio}`);
});

test('faster speech gives a higher syllable rate', () => {
    const slow = voice.extractFeatures(synth({ rate: 2.5 }), 48000);
    const fast = voice.extractFeatures(synth({ rate: 5 }), 48000);
    assert.ok(fast.syllable_rate > slow.syllable_rate, `${fast.syllable_rate} vs ${slow.syllable_rate}`);
});

test('quieter speech gives lower loudness', () => {
    const loud = voice.extractFeatures(synth({ amp: 0.4 }), 48000);
    const quiet = voice.extractFeatures(synth({ amp: 0.05 }), 48000);
    assert.ok(quiet.loudness_db < loud.loudness_db - 10);
});

test('silence returns null', () => {
    assert.strictEqual(voice.extractFeatures(new Float32Array(48000 * 2), 48000), null);
});

test('combine weights by speech time and baseline needs 3 check-ins', () => {
    const a = { pitch_hz: 100, pitch_variability_st: 2, loudness_db: -20, pause_ratio: 0.2, syllable_rate: 4, speech_seconds: 3 };
    const b = { pitch_hz: 200, pitch_variability_st: 4, loudness_db: -30, pause_ratio: 0.4, syllable_rate: 2, speech_seconds: 1 };
    const c = voice.combine([a, null, b]);
    assert.strictEqual(c.pitch_hz, 125);
    assert.strictEqual(c.speech_seconds, 4);

    const store = new Map();
    const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    voice.rememberFeatures(storage, a);
    voice.rememberFeatures(storage, a);
    assert.strictEqual(voice.loadBaseline(storage), null);
    voice.rememberFeatures(storage, b);
    assert.strictEqual(voice.loadBaseline(storage).pitch_hz, 100);
});

test('the same speech further from the mic keeps its pace and pauses', () => {
    const near = voice.extractFeatures(synth({ amp: 0.3 }), 48000);
    const far = voice.extractFeatures(synth({ amp: 0.04 }), 48000);
    assert.ok(Math.abs(near.pause_ratio - far.pause_ratio) < 0.02, `${near.pause_ratio} vs ${far.pause_ratio}`);
    assert.strictEqual(near.syllable_rate, far.syllable_rate);
});
