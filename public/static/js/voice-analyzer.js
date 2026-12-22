// MoodLens on-device voice analysis.
//
// Measures how someone spoke (pitch, pitch movement, loudness, pace and
// pauses) from a recording, entirely in the browser. Audio never leaves the
// device: only these few numbers are sent to the server.
//
// Works in browsers (window.MoodLensVoice) and in Node for tests.

(function (root) {
    'use strict';

    const FRAME_SEC = 0.04;   // 40 ms analysis window
    const HOP_SEC = 0.02;     // 20 ms hop
    const MIN_PITCH_HZ = 70;
    const MAX_PITCH_HZ = 400;
    const MIN_SPEECH_RMS = 0.003;   // quieter than this is treated as silence
    // v2: the measurements changed, so older saved baselines aren't comparable.
    const BASELINE_KEY = 'moodlens_voice_baseline_v2';
    const BASELINE_SIZE = 10;
    const BASELINE_MIN = 3;
    const FEATURE_KEYS = ['pitch_hz', 'pitch_variability_st', 'loudness_db', 'pause_ratio', 'syllable_rate'];

    function percentile(values, p) {
        if (!values.length) return 0;
        const sorted = Array.from(values).sort((a, b) => a - b);
        const idx = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
        return sorted[idx];
    }

    function mean(values) {
        return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    }

    function std(values) {
        if (values.length < 2) return 0;
        const m = mean(values);
        return Math.sqrt(mean(values.map(v => (v - m) * (v - m))));
    }

    function frameRms(samples, start, size) {
        let sum = 0;
        for (let i = start; i < start + size; i++) sum += samples[i] * samples[i];
        return Math.sqrt(sum / size);
    }

    // Normalized autocorrelation pitch estimate; returns 0 when unvoiced.
    function framePitch(samples, start, size, sampleRate) {
        const minLag = Math.floor(sampleRate / MAX_PITCH_HZ);
        const maxLag = Math.min(size - 1, Math.ceil(sampleRate / MIN_PITCH_HZ));
        let energy = 0;
        for (let i = start; i < start + size; i++) energy += samples[i] * samples[i];
        if (energy === 0) return 0;
        let bestLag = 0;
        let best = 0;
        for (let lag = minLag; lag <= maxLag; lag++) {
            let corr = 0;
            let e1 = 0;
            let e2 = 0;
            for (let i = start; i < start + size - lag; i++) {
                corr += samples[i] * samples[i + lag];
                e1 += samples[i] * samples[i];
                e2 += samples[i + lag] * samples[i + lag];
            }
            const norm = corr / (Math.sqrt(e1 * e2) || 1);
            if (norm > best) {
                best = norm;
                bestLag = lag;
            }
        }
        return best > 0.6 && bestLag ? sampleRate / bestLag : 0;
    }

    // Average-and-decimate to about 16 kHz so pitch tracking stays fast.
    function downsample(samples, sampleRate) {
        const factor = Math.floor(sampleRate / 16000);
        if (factor <= 1) return { samples, sampleRate };
        const out = new Float32Array(Math.floor(samples.length / factor));
        for (let i = 0; i < out.length; i++) {
            let sum = 0;
            for (let j = 0; j < factor; j++) sum += samples[i * factor + j];
            out[i] = sum / factor;
        }
        return { samples: out, sampleRate: sampleRate / factor };
    }

    // Extract speaking features from mono PCM samples.
    function extractFeatures(rawSamples, rawSampleRate) {
        const { samples, sampleRate } = downsample(rawSamples, rawSampleRate);
        const frame = Math.round(FRAME_SEC * sampleRate);
        const hop = Math.round(HOP_SEC * sampleRate);
        const rms = [];
        for (let start = 0; start + frame <= samples.length; start += hop) {
            rms.push(frameRms(samples, start, frame));
        }
        if (rms.length < 10) return null;

        // The speech threshold follows how loud this recording is, so the same
        // words further from the mic don't look like extra pauses.
        const loud = percentile(rms, 0.9);
        if (loud < MIN_SPEECH_RMS) return null;
        const threshold = Math.min(Math.max(percentile(rms, 0.1) * 3, loud * 0.06), loud * 0.5);
        const speech = rms.map(v => v > threshold);
        const first = speech.indexOf(true);
        const last = speech.lastIndexOf(true);
        if (first < 0) return null;

        const span = speech.slice(first, last + 1);
        const speechFrames = span.filter(Boolean).length;
        const speechSeconds = speechFrames * HOP_SEC;
        if (speechSeconds < 0.5) return null;

        // Pitch over voiced speech frames.
        const pitches = [];
        for (let i = first; i <= last; i++) {
            if (!speech[i]) continue;
            const p = framePitch(samples, i * hop, frame, sampleRate);
            if (p) pitches.push(p);
        }
        const pitchHz = pitches.length ? percentile(pitches, 0.5) : 0;
        // Jumps of more than 7 semitones are nearly always octave errors.
        const semitones = pitches.map(p => 12 * Math.log2(p / (pitchHz || 1))).filter(st => Math.abs(st) <= 7);

        // Loudness of speech frames in dBFS.
        const speechRms = [];
        for (let i = first; i <= last; i++) if (speech[i]) speechRms.push(rms[i]);
        const loudnessDb = 20 * Math.log10(mean(speechRms) || 1e-6);

        // Syllable-like energy peaks per second of speech.
        const smooth = rms.map((_, i) => mean(rms.slice(Math.max(0, i - 2), i + 3)));
        const minGap = Math.round(0.12 / HOP_SEC);
        let peaks = 0;
        let lastPeak = -minGap;
        for (let i = Math.max(1, first); i < Math.min(smooth.length - 1, last + 1); i++) {
            if (smooth[i] > threshold * 1.5 && smooth[i] >= smooth[i - 1] && smooth[i] > smooth[i + 1] && i - lastPeak >= minGap) {
                peaks++;
                lastPeak = i;
            }
        }

        const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
        return {
            pitch_hz: round(pitchHz, 1),
            pitch_variability_st: round(std(semitones), 2),
            loudness_db: round(loudnessDb, 1),
            pause_ratio: round(1 - speechFrames / span.length, 3),
            syllable_rate: round(peaks / speechSeconds, 2),
            speech_seconds: round(speechSeconds, 2),
        };
    }

    // Decode a recorded Blob and extract features (browser only).
    async function analyzeBlob(blob) {
        const AudioCtx = root.AudioContext || root.webkitAudioContext;
        const ctx = new AudioCtx();
        try {
            const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
            return extractFeatures(buffer.getChannelData(0), buffer.sampleRate);
        } finally {
            ctx.close();
        }
    }

    // Combine several recordings, weighting by how long the person spoke.
    function combine(featureList) {
        const valid = featureList.filter(Boolean);
        if (!valid.length) return null;
        const total = valid.reduce((a, f) => a + f.speech_seconds, 0);
        const out = { speech_seconds: Math.round(total * 100) / 100 };
        for (const key of FEATURE_KEYS) {
            const withValue = key === 'pitch_hz' ? valid.filter(f => f.pitch_hz > 0) : valid;
            const weight = withValue.reduce((a, f) => a + f.speech_seconds, 0) || 1;
            out[key] = Math.round(withValue.reduce((a, f) => a + f[key] * f.speech_seconds, 0) / weight * 1000) / 1000;
        }
        return out;
    }

    // The student's own baseline: medians of their recent check-ins, kept only on this device.
    function loadBaseline(storage) {
        try {
            const history = JSON.parse(storage.getItem(BASELINE_KEY) || '[]');
            if (history.length < BASELINE_MIN) return null;
            const baseline = {};
            for (const key of FEATURE_KEYS) baseline[key] = percentile(history.map(h => h[key]), 0.5);
            return baseline;
        } catch (e) {
            return null;
        }
    }

    function rememberFeatures(storage, features) {
        try {
            const history = JSON.parse(storage.getItem(BASELINE_KEY) || '[]');
            const entry = {};
            for (const key of FEATURE_KEYS) entry[key] = features[key];
            history.push(entry);
            storage.setItem(BASELINE_KEY, JSON.stringify(history.slice(-BASELINE_SIZE)));
        } catch (e) {
            // Storage full or disabled: baseline just won't build up.
        }
    }

    const api = { extractFeatures, analyzeBlob, combine, loadBaseline, rememberFeatures, FEATURE_KEYS, BASELINE_KEY };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.MoodLensVoice = api;
    }
})(typeof window !== 'undefined' ? window : globalThis);
