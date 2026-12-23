'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DrawingUtils, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { Alert, StatusPill, primaryButtonClass, secondaryButtonClass } from '@/components/ui';

export type GestureResult = {
  amount: number;
  fingers: number;
  label: string;
  stable: boolean;
};

type HandGestureScannerProps = {
  onGesture: (result: GestureResult) => void;
  disabled?: boolean;
};

const MODEL_URL = '/models/hand_landmarker.task';
const WASM_URL = '/mediapipe/wasm';
const AMOUNT_BY_FINGERS: Record<number, number> = { 0: 0, 1: 10, 2: 20, 3: 30, 4: 40, 5: 100 };
const LABEL_BY_FINGERS: Record<number, string> = {
  0: 'Closed hand · hold to clear',
  1: '1 finger · 10 FPC',
  2: '2 fingers · 20 FPC',
  3: '3 fingers · 30 FPC',
  4: '4 fingers · 40 FPC',
  5: 'Open hand · 100 FPC',
};

function countExtendedFingers(hand: { x: number; y: number }[], handedness: string) {
  let count = 0;
  const fingerPairs: [number, number][] = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18],
  ];
  for (const [tip, pip] of fingerPairs) if (hand[tip].y < hand[pip].y) count += 1;
  const thumbOpen = handedness === 'Left' ? hand[4].x > hand[3].x : hand[4].x < hand[3].x;
  if (thumbOpen) count += 1;
  return count;
}

/**
 * Optional hand-landmark gesture cue demo. It only suggests an amount for the
 * form — it is not palmprint, palm-vein, or identity verification, and it
 * never authorizes a payment. Kept for completeness; current dashboards use
 * the honest manual, face-lookup, and air-writing helpers instead.
 */
export default function HandGestureScanner({ onGesture, disabled = false }: HandGestureScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const candidateRef = useRef<number | null>(null);
  const stableFramesRef = useRef(0);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [result, setResult] = useState<GestureResult>({
    amount: 0,
    fingers: 0,
    label: 'Show 1–5 fingers or an open hand',
    stable: false,
  });
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) streamRef.current.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadHandModel() {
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
          setModelsLoaded(true);
        } else {
          landmarker.close();
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Hand-landmark demo model could not load.');
        }
      }
    }
    void loadHandModel();
    return () => {
      cancelled = true;
      stopCamera();
      landmarkerRef.current?.close();
    };
  }, [stopCamera]);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !canvas || !landmarker || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(scanFrame);
      return;
    }
    const width = video.clientWidth || 480;
    const height = video.clientHeight || 360;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    const detection = landmarker.detectForVideo(video, performance.now());
    if (detection.landmarks.length > 0) {
      const hand = detection.landmarks[0];
      const handedness =
        detection.handedness[0]?.[0]?.displayName || detection.handedness[0]?.[0]?.categoryName || 'Right';
      const fingers = countExtendedFingers(hand, handedness);
      const amount = AMOUNT_BY_FINGERS[fingers] ?? 0;
      const label = LABEL_BY_FINGERS[fingers] ?? 'Gesture cue not recognized';
      const drawing = new DrawingUtils(ctx);
      drawing.drawConnectors(hand, HandLandmarker.HAND_CONNECTIONS, { color: '#2563EB', lineWidth: 3 });
      drawing.drawLandmarks(hand, { color: '#0F766E', lineWidth: 1, radius: 4 });
      if (candidateRef.current === fingers) stableFramesRef.current += 1;
      else {
        candidateRef.current = fingers;
        stableFramesRef.current = 1;
      }
      const stable = stableFramesRef.current >= 8;
      const next = { amount, fingers, label, stable };
      setResult(next);
      onGesture(next);
    } else {
      candidateRef.current = null;
      stableFramesRef.current = 0;
      setResult((current) => ({ ...current, stable: false, label: 'Show your hand to choose a suggested amount' }));
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [onGesture]);

  const startCamera = async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not supported in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to access camera. Please allow camera permissions.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-canvas">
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
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted">
            {modelsLoaded
              ? 'Camera is off. Start it to try the optional hand-landmark gesture cue.'
              : 'Loading optional hand-landmark demo model…'}
          </div>
        )}
        {cameraActive && (
          <div className="pointer-events-none absolute right-3 top-3 rounded-xl border border-brand/20 bg-surface/95 px-4 py-3 text-right shadow-sm backdrop-blur">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-brand">Suggested amount</p>
            <p className="text-3xl font-extrabold text-ink tabular-nums">
              {result.amount}
              <span className="ml-1 text-sm font-medium text-muted">FPC</span>
            </p>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3">
        <div>
          <p className="text-sm font-semibold text-ink">{result.label}</p>
          <p className="text-xs text-muted">
            Hand landmarks: {result.fingers ? 'detected' : 'waiting'} · {result.stable ? 'stable cue' : 'hold steady'}
          </p>
        </div>
        <StatusPill tone={result.stable ? 'success' : 'info'}>{result.stable ? 'Cue steady' : 'Scanning'}</StatusPill>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-xs leading-5 text-muted">
        Optional experimental gesture cue only — not palmprint, palm-vein, or identity verification. It never authorizes
        a payment.
      </p>
      <div className="flex gap-3">
        {!cameraActive ? (
          <button
            type="button"
            disabled={!modelsLoaded || disabled}
            onClick={() => void startCamera()}
            className={`${primaryButtonClass} flex-1`}
          >
            {modelsLoaded ? 'Start gesture camera' : 'Loading model…'}
          </button>
        ) : (
          <button type="button" disabled={disabled} onClick={stopCamera} className={`${secondaryButtonClass} flex-1`}>
            Stop camera
          </button>
        )}
      </div>
    </div>
  );
}
