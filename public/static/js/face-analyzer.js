// MoodLens on-device face cues.
//
// Measures three things a face can visibly do (smile, raised eyebrows, lowered
// eyebrows) with MediaPipe Face Landmarker. It doesn't guess an emotion.
// Camera frames never leave the device: only these three numbers are sent to
// the server.
//
// About 8 MB downloads the first time and is then cached by the browser.

// Keep this version: from 1.0.0 the library sends usage metrics to Google.
const MEDIAPIPE_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const CUE_SHAPES = {
    smile: ['mouthSmileLeft', 'mouthSmileRight'],
    brows_raised: ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight'],
    brows_lowered: ['browDownLeft', 'browDownRight'],
};

let landmarkerPromise = null;

function loadFaceModel(onProgress) {
    if (!landmarkerPromise) {
        landmarkerPromise = (async () => {
            const { FaceLandmarker, FilesetResolver } = await import(`${MEDIAPIPE_URL}/vision_bundle.mjs`);
            if (onProgress) onProgress(0.1);
            const files = await FilesetResolver.forVisionTasks(`${MEDIAPIPE_URL}/wasm`);
            const response = await fetch(MODEL_URL);
            if (!response.ok) throw new Error(`Face model download failed (${response.status})`);
            const model = new Uint8Array(await response.arrayBuffer());
            if (onProgress) onProgress(0.5);
            return FaceLandmarker.createFromOptions(files, {
                baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
                outputFaceBlendshapes: true,
            });
        })();
        // Allow a retry if loading fails (e.g. offline).
        landmarkerPromise.catch(() => { landmarkerPromise = null; });
    }
    return landmarkerPromise;
}

// Average each cue (0 to 1) over the frames (data URLs) where a face was found.
async function analyzeFrames(frames, onProgress) {
    const landmarker = await loadFaceModel(onProgress);
    const readings = [];
    for (const frame of frames) {
        const image = new Image();
        image.src = frame;
        await image.decode();
        const [face] = landmarker.detect(image).faceBlendshapes;
        if (face) {
            readings.push(Object.fromEntries(face.categories.map(c => [c.categoryName, c.score])));
        }
    }
    if (!readings.length) {
        throw new Error('No face found');
    }
    const average = values => values.reduce((a, b) => a + b, 0) / values.length;
    return Object.fromEntries(Object.entries(CUE_SHAPES).map(([cue, shapes]) => [
        cue,
        Math.round(average(readings.flatMap(reading => shapes.map(shape => reading[shape]))) * 1000) / 1000,
    ]));
}

window.MoodLensFace = { loadFaceModel, analyzeFrames };
window.dispatchEvent(new Event('moodlens-face-ready'));
