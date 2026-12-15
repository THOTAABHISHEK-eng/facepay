'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DrawingUtils, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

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

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm';
const AMOUNT_BY_FINGERS: Record<number, number> = { 0: 0, 1: 10, 2: 20, 3: 30, 4: 40, 5: 100 };
const LABEL_BY_FINGERS: Record<number, string> = { 0: 'Fist · hold to clear', 1: '1 finger · 10 FPC', 2: '2 fingers · 20 FPC', 3: '3 fingers · 30 FPC', 4: '4 fingers · 40 FPC', 5: 'Open palm · 100 FPC' };

function countExtendedFingers(hand: { x: number; y: number }[], handedness: string) {
  let count = 0;
  const fingerPairs: [number, number][] = [[8, 6], [12, 10], [16, 14], [20, 18]];
  for (const [tip, pip] of fingerPairs) if (hand[tip].y < hand[pip].y) count += 1;
  const thumbOpen = handedness === 'Left' ? hand[4].x > hand[3].x : hand[4].x < hand[3].x;
  if (thumbOpen) count += 1;
  return count;
}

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
  const [result, setResult] = useState<GestureResult>({ amount: 0, fingers: 0, label: 'Show 1–5 fingers or an open palm', stable: false });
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
        const landmarker = await HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.65,
          minHandPresenceConfidence: 0.65,
          minTrackingConfidence: 0.65,
        });
        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setModelsLoaded(true);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load palm recognition model.');
      }
    }
    loadHandModel();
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
      // Intentional self-scheduling camera frame loop; stopCamera cancels the pending frame.
      // eslint-disable-next-line react-hooks/immutability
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
      const handedness = detection.handedness[0]?.[0]?.displayName || detection.handedness[0]?.[0]?.categoryName || 'Right';
      const fingers = countExtendedFingers(hand, handedness);
      const amount = AMOUNT_BY_FINGERS[fingers] ?? 0;
      const label = LABEL_BY_FINGERS[fingers] ?? 'Gesture not recognized';
      const drawing = new DrawingUtils(ctx);
      drawing.drawConnectors(hand, HandLandmarker.HAND_CONNECTIONS, { color: '#22d3ee', lineWidth: 3 });
      drawing.drawLandmarks(hand, { color: '#a7f3d0', lineWidth: 1, radius: 4 });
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
      setResult((current) => ({ ...current, stable: false, label: 'Show your palm to choose an amount' }));
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [onGesture]);

  const startCamera = async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not supported in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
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
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-emerald-500/30 bg-slate-950">
        <video ref={videoRef} playsInline muted className={`h-full w-full object-cover -scale-x-100 ${cameraActive ? 'block' : 'hidden'}`} />
        <canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 ${cameraActive ? 'block' : 'hidden'}`} />
        {!cameraActive && <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-400">{modelsLoaded ? 'Camera is off. Start it to recognize your palm.' : 'Loading palm recognition model...'}</div>}
        {cameraActive && <div className="pointer-events-none absolute right-3 top-3 rounded-xl border border-emerald-300/40 bg-slate-950/80 px-4 py-3 text-right backdrop-blur"><p className="text-[10px] uppercase tracking-widest text-emerald-300">Gesture amount</p><p className="text-3xl font-extrabold text-white">{result.amount}<span className="ml-1 text-sm font-medium text-emerald-300">FPC</span></p></div>}
      </div>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3"><div><p className="text-sm font-semibold text-white">{result.label}</p><p className="text-xs text-slate-500">Palm landmarks: {result.fingers ? 'detected' : 'waiting'} · {result.stable ? 'stable gesture' : 'hold steady'}</p></div><span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase ${result.stable ? 'bg-emerald-400/15 text-emerald-300' : 'bg-amber-400/15 text-amber-300'}`}>{result.stable ? 'Ready' : 'Scanning'}</span></div>
      {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
      <div className="flex gap-3">{!cameraActive ? <button type="button" disabled={!modelsLoaded || disabled} onClick={startCamera} className="flex-1 rounded-lg border border-slate-700 bg-slate-800 py-3 text-sm font-semibold text-white transition hover:border-emerald-500 disabled:opacity-50">{modelsLoaded ? 'Start Palm Camera' : 'Loading Model...'}</button> : <button type="button" disabled={disabled} onClick={stopCamera} className="flex-1 rounded-lg border border-slate-700 py-3 text-sm text-slate-300 hover:bg-slate-800">Stop Camera</button>}</div>
    </div>
  );
}
