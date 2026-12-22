'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DrawingUtils, FilesetResolver, HandLandmarker, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { useStopCameraWhenHidden } from '@/lib/use-camera-lifecycle';

const MODEL_URL = '/models/hand_landmarker.task';
const WASM_URL = '/mediapipe/wasm';
const STABLE_FRAMES_REQUIRED = 8;

type HandPoint = NormalizedLandmark;
type GestureCue = 'thumbs_up' | 'open_palm' | null;

type HandGestureScannerProps = {
  onCapture: (landmarks: number[]) => Promise<void> | void;
  disabled?: boolean;
};

function dist(hand: HandPoint[], i: number, j: number): number {
  return Math.hypot(hand[i].x - hand[j].x, hand[i].y - hand[j].y);
}

function fingerExtended(hand: HandPoint[], mcp: number, pip: number, tip: number): boolean {
  const wristTip = dist(hand, 0, tip);
  return wristTip > dist(hand, 0, pip) * 1.12 && wristTip > dist(hand, 0, mcp) * 1.18;
}

function thumbExtended(hand: HandPoint[]): boolean {
  const wristTip = dist(hand, 0, 4);
  return wristTip > dist(hand, 0, 3) * 1.05 && wristTip > dist(hand, 0, 2) * 1.15;
}

/** Mirrors the server's confirmation-gesture classifier as a capture cue only. */
function classifyCue(hand: HandPoint[]): GestureCue {
  if (hand.length < 21) return null;
  const extended = [
    fingerExtended(hand, 5, 6, 8),
    fingerExtended(hand, 9, 10, 12),
    fingerExtended(hand, 13, 14, 16),
    fingerExtended(hand, 17, 18, 20),
  ].filter(Boolean).length;
  const thumb = thumbExtended(hand);

  if (extended === 4 && thumb) return 'open_palm';

  if (
    extended === 0 &&
    thumb &&
    hand[4].y < hand[3].y - 0.005 &&
    hand[4].y < hand[2].y - 0.02 &&
    hand[4].y < hand[1].y - 0.03
  ) {
    return 'thumbs_up';
  }
  return null;
}

function flattenLandmarks(hand: HandPoint[]): number[] | null {
  const flat: number[] = [];
  for (let i = 0; i < 21; i += 1) {
    const x = hand[i]?.x;
    const y = hand[i]?.y;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    flat.push(x, y);
  }
  return flat;
}

function cueLabel(cue: GestureCue): string {
  if (cue === 'thumbs_up') return 'Thumbs-up detected · hold steady';
  if (cue === 'open_palm') return 'Open palm detected · hold steady';
  return 'Show a deliberate thumbs-up or open palm to confirm';
}

/**
 * Captures a deliberate confirmation gesture (thumbs-up or open palm) as 21
 * MediaPipe hand landmarks and sends them to the server for classification.
 * The browser cue only decides when to submit; the server rejects missing,
 * invalid or out-of-order gestures.
 */
export default function HandGestureScanner({ onCapture, disabled = false }: HandGestureScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectionRef = useRef(0);
  const stableFramesRef = useRef(0);
  const candidateRef = useRef<GestureCue>(null);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);
  const cameraActiveRef = useRef(false);
  const startRequestRef = useRef(0);
  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;

  const [modelState, setModelState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraActive, setCameraActive] = useState(false);
  const [cue, setCue] = useState<GestureCue>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    // Cancel any in-flight getUserMedia()/play() request as well.
    startRequestRef.current += 1;
    cameraActiveRef.current = false;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) streamRef.current.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    stableFramesRef.current = 0;
    candidateRef.current = null;
    if (mountedRef.current) {
      setCue(null);
      setCameraActive(false);
    }
  }, []);

  useStopCameraWhenHidden(stopCamera);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    async function loadModel() {
      try {
        const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
        let landmarker: HandLandmarker;
        try {
          landmarker = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.65,
            minHandPresenceConfidence: 0.65,
            minTrackingConfidence: 0.65,
          });
        } catch {
          landmarker = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.55,
            minHandPresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        }
        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setModelState('ready');
        } else {
          landmarker.close();
        }
      } catch (err) {
        if (!cancelled) {
          setModelState('error');
          setError(
            err instanceof Error
              ? err.message
              : 'Hand landmark model could not load. Check that the local model files exist.'
          );
        }
      }
    }
    void loadModel();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      stopCamera();
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, [stopCamera]);

  const scanFrame = useCallback(
    (now: number) => {
      if (!cameraActiveRef.current) {
        rafRef.current = null;
        return;
      }
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !canvas || !landmarker || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(scanFrame);
        return;
      }
      if (now - lastDetectionRef.current < 80) {
        rafRef.current = requestAnimationFrame(scanFrame);
        return;
      }
      lastDetectionRef.current = now;

      const width = video.clientWidth || 480;
      const height = video.clientHeight || 360;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      const result = landmarker.detectForVideo(video, now);
      const hand = result.landmarks[0] as HandPoint[] | undefined;
      if (hand && hand.length >= 21) {
        const drawing = new DrawingUtils(ctx);
        drawing.drawConnectors(hand, HandLandmarker.HAND_CONNECTIONS, { color: '#2563EB', lineWidth: 3 });
        drawing.drawLandmarks(hand, { color: '#0F766E', lineWidth: 1, radius: 4 });

        const nextCue = classifyCue(hand);
        if (mountedRef.current) setCue(nextCue);
        if (nextCue === null) {
          candidateRef.current = null;
          stableFramesRef.current = 0;
        } else {
          if (candidateRef.current === nextCue) stableFramesRef.current += 1;
          else {
            candidateRef.current = nextCue;
            stableFramesRef.current = 1;
          }
          if (stableFramesRef.current >= STABLE_FRAMES_REQUIRED && !submittingRef.current) {
            const landmarks = flattenLandmarks(hand);
            if (landmarks) {
              submittingRef.current = true;
              setSubmitting(true);
              setError(null);
              Promise.resolve(onCaptureRef.current(landmarks))
                .catch((err) => {
                  if (mountedRef.current) {
                    setError(err instanceof Error ? err.message : 'Gesture capture could not be submitted.');
                  }
                })
                .finally(() => {
                  submittingRef.current = false;
                  stableFramesRef.current = 0;
                  candidateRef.current = null;
                  if (mountedRef.current) setSubmitting(false);
                  // Capture attempt is finished (success or failure): turn the camera off.
                  stopCamera();
                });
            }
          }
        }
      } else {
        if (mountedRef.current) setCue(null);
        candidateRef.current = null;
        stableFramesRef.current = 0;
      }
      if (cameraActiveRef.current) rafRef.current = requestAnimationFrame(scanFrame);
      else rafRef.current = null;
    },
    [stopCamera]
  );

  const startCamera = async () => {
    const requestId = startRequestRef.current + 1;
    startRequestRef.current = requestId;
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not supported in this browser.');
      const host = window.location.hostname;
      if (!window.isSecureContext && host !== 'localhost' && host !== '127.0.0.1') {
        throw new Error('Camera access requires HTTPS or http://localhost:3000.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (requestId !== startRequestRef.current || !mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.srcObject = stream;
      await video.play();
      if (requestId !== startRequestRef.current || !mountedRef.current) {
        if (streamRef.current === stream) stopCamera();
        else stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraActiveRef.current = true;
      stableFramesRef.current = 0;
      candidateRef.current = null;
      lastDetectionRef.current = 0;
      setCue(null);
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      if (requestId !== startRequestRef.current) return;
      stopCamera();
      if (!mountedRef.current) return;
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Camera permission was denied. Allow camera access and refresh the page.');
      } else if (err instanceof DOMException && err.name === 'NotReadableError') {
        setError('The camera is busy in another application. Close it and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to access the camera.');
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-ink">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full -scale-x-100 object-cover ${cameraActive ? 'block' : 'hidden'}`}
        />
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 ${cameraActive ? 'block' : 'hidden'}`}
        />
        {!cameraActive && (
          <div className="flex h-full items-center justify-center p-5 text-center text-sm text-soft-blue/80">
            {modelState === 'loading'
              ? 'Loading the hand-landmark model…'
              : modelState === 'error'
                ? 'Hand landmark model failed to load.'
                : 'Camera is off. Start it to show your confirmation gesture.'}
          </div>
        )}
        {cameraActive && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-ink/80 px-3 py-2 text-xs text-white backdrop-blur">
            {submitting ? 'Submitting confirmation gesture…' : cueLabel(cue)}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span
          className={
            submitting
              ? 'font-semibold text-brand-strong'
              : cue
                ? 'font-semibold text-teal-strong'
                : 'text-muted'
          }
        >
          {submitting
            ? 'Classifying gesture on the server…'
            : cue === 'thumbs_up'
              ? 'Thumbs-up seen · hold steady'
              : cue === 'open_palm'
                ? 'Open palm seen · hold steady'
                : 'Waiting for thumbs-up or open palm'}
        </span>
        <span className="text-muted">{modelState === 'ready' ? 'Local model ready' : modelState}</span>
      </div>
      {cameraActive && (
        <p className="text-xs leading-5 text-muted">
          Camera is active only for this gesture capture. It stops automatically after capture, when you press Stop
          camera, switch tabs, or leave the page.
        </p>
      )}
      {error && <div className="rounded-lg border border-error/25 bg-red-50 p-3 text-sm text-error">{error}</div>}
      {!cameraActive ? (
        <button
          type="button"
          disabled={disabled || modelState !== 'ready'}
          onClick={() => void startCamera()}
          className="w-full rounded-xl border border-teal/25 bg-soft-teal py-3 text-sm font-semibold text-teal-strong transition hover:bg-teal/10 disabled:opacity-50"
        >
          {modelState === 'ready' ? 'Start gesture camera' : 'Loading hand model…'}
        </button>
      ) : (
        <button
          type="button"
          disabled={submitting}
          onClick={stopCamera}
          className="w-full rounded-xl border border-line bg-surface py-3 text-sm font-semibold text-muted transition hover:bg-canvas disabled:opacity-50"
        >
          Stop camera
        </button>
      )}
    </div>
  );
}
