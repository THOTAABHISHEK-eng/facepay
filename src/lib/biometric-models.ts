'use client';

// Shared singleton loaders for biometric ML models.
// Ensures MediaPipe HandLandmarker (~7.5 MB model + ~14 MB WASM) and face-api
// nets (~6.7 MB) are downloaded and initialized at most once per browser tab
// and reused across onboarding, palm verification and gesture verification steps.

import type { HandLandmarker } from '@mediapipe/tasks-vision';

const HAND_MODEL_URL = '/models/hand_landmarker.task';
const MEDIAPIPE_WASM_URL = '/mediapipe/wasm';

type FaceApiModule = typeof import('@vladmandic/face-api');

let handLandmarkerPromise: Promise<HandLandmarker> | null = null;
let handLandmarkerInstance: HandLandmarker | null = null;

let faceApiPromise: Promise<FaceApiModule> | null = null;
let faceApiInstance: FaceApiModule | null = null;

/**
 * Lazily loads and caches a single MediaPipe HandLandmarker instance.
 * Callers must NOT call `.close()` on the returned instance so sibling
 * biometric steps can reuse it without re-initializing WASM.
 */
export function loadSharedHandLandmarker(): Promise<HandLandmarker> {
  if (handLandmarkerInstance) return Promise.resolve(handLandmarkerInstance);
  if (handLandmarkerPromise) return handLandmarkerPromise;

  handLandmarkerPromise = (async () => {
    const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
    let landmarker: HandLandmarker;
    try {
      landmarker = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6,
      });
    } catch {
      landmarker = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      });
    }
    handLandmarkerInstance = landmarker;
    return landmarker;
  })().catch((err) => {
    handLandmarkerPromise = null;
    throw err;
  });

  return handLandmarkerPromise;
}

/**
 * Lazily loads and caches @vladmandic/face-api along with its detector,
 * landmark and recognition weights.
 */
export function loadSharedFaceApi(): Promise<FaceApiModule> {
  if (faceApiInstance) return Promise.resolve(faceApiInstance);
  if (faceApiPromise) return faceApiPromise;

  faceApiPromise = (async () => {
    const faceapi = await import('@vladmandic/face-api');
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
      faceapi.nets.faceLandmark68Net.loadFromUri('/models'),
      faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
    ]);
    faceApiInstance = faceapi;
    return faceapi;
  })().catch((err) => {
    faceApiPromise = null;
    throw err;
  });

  return faceApiPromise;
}

/** Optional non-blocking preload hints (call only when user enters biometric flow). */
export function preloadHandLandmarker(): void {
  if (!handLandmarkerInstance && !handLandmarkerPromise) {
    void loadSharedHandLandmarker().catch(() => {});
  }
}

export function preloadFaceApi(): void {
  if (!faceApiInstance && !faceApiPromise) {
    void loadSharedFaceApi().catch(() => {});
  }
}
