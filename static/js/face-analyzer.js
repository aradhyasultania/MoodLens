// MoodLens on-device face expression analysis.
//
// Runs a facial-expression model in the browser with transformers.js.
// Camera frames never leave the device: only the averaged expression scores
// are sent to the server.
//
// The model (~90 MB, 8-bit quantized) downloads the first time and is then
// cached by the browser.

const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const MODEL_ID = 'Xenova/facial_emotions_image_detection';
const MODEL_DTYPE = 'q8';

let classifierPromise = null;

function loadFaceModel(onProgress) {
    if (!classifierPromise) {
        classifierPromise = (async () => {
            const { pipeline, env } = await import(TRANSFORMERS_URL);
            env.allowLocalModels = false;
            return pipeline('image-classification', MODEL_ID, {
                dtype: MODEL_DTYPE,
                progress_callback: (event) => {
                    if (onProgress && event.status === 'progress' && event.total) {
                        onProgress(event.loaded / event.total);
                    }
                },
            });
        })();
        // Allow a retry if loading fails (e.g. offline).
        classifierPromise.catch(() => { classifierPromise = null; });
    }
    return classifierPromise;
}

// Average expression scores over several frames (data URLs or canvases).
async function analyzeFrames(frames, onProgress) {
    if (!frames.length) {
        throw new Error('No frames to analyze');
    }
    const classifier = await loadFaceModel(onProgress);
    const totals = {};
    for (const frame of frames) {
        const output = await classifier(frame, { top_k: null });
        for (const { label, score } of output) {
            const key = label.toLowerCase();
            totals[key] = (totals[key] || 0) + score;
        }
    }
    const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
    const averaged = {};
    for (const [label, value] of Object.entries(totals)) {
        averaged[label] = Math.round((value / sum) * 10000) / 10000;
    }
    return averaged;
}

window.MoodLensFace = { loadFaceModel, analyzeFrames };
window.dispatchEvent(new Event('moodlens-face-ready'));
