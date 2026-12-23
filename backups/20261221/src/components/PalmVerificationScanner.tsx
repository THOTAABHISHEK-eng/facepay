'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

const PALM_MODEL_URL = '/models/hand_landmarker.task';
const WASM_URL = '/mediapipe/wasm';
const PALM_POINTS = [0, 1, 5, 9, 13, 17, 8, 20];

function isExtended(hand: { x: number; y: number }[], tip: number, pip: number) {
  return hand[tip].y < hand[pip].y;
}

function openPalmScore(hand: { x: number; y: number }[]) {
  return [8, 12, 16, 20].filter((tip) => isExtended(hand, tip, tip - 2)).length;
}

export default function PalmVerificationScanner({ onVerified, disabled = false }: { onVerified: () => void; disabled?: boolean }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const stableFramesRef = useRef(0);
  const verifiedRef = useRef(false);
  const lastDetectionRef = useRef(0);
  const [modelState, setModelState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [cameraActive, setCameraActive] = useState(false);
  const [palmDetected, setPalmDetected] = useState(false);
  const [verified, setVerified] = useState(false);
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
    async function loadModel() {
      try {
        const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
        let landmarker: HandLandmarker;
        try {
          landmarker = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: PALM_MODEL_URL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6,
          });
        } catch {
          landmarker = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: PALM_MODEL_URL, delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.55,
          });
        }
        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setModelState('ready');
        } else landmarker.close();
      } catch (err) {
        if (!cancelled) {
          setModelState('error');
          setError(err instanceof Error ? err.message : 'Hand landmark model could not load. Check that the local model files exist.');
        }
      }
    }
    loadModel();
    return () => {
      cancelled = true;
      stopCamera();
      landmarkerRef.current?.close();
    };
  }, [stopCamera]);

  const scanFrame = useCallback((now: number) => {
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
    const hand = result.landmarks[0];
    if (hand) {
      const openScore = openPalmScore(hand);
      const isOpenPalm = openScore >= 4;
      setPalmDetected(isOpenPalm);
      if (isOpenPalm) stableFramesRef.current += 1;
      else stableFramesRef.current = 0;
      PALM_POINTS.forEach((index, spotIndex) => {
        const point = hand[index];
        const x = (1 - point.x) * width;
        const y = point.y * height;
        ctx.beginPath();
        ctx.arc(x, y, spotIndex === 0 ? 8 : 6, 0, Math.PI * 2);
        ctx.fillStyle = stableFramesRef.current >= 8 ? '#0F766E' : '#2563EB';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(String(spotIndex + 1), x + 8, y - 8);
      });
      if (stableFramesRef.current >= 8 && !verifiedRef.current) {
        verifiedRef.current = true;
        setVerified(true);
        setPalmDetected(true);
        onVerified();
        stopCamera();
      }
    } else {
      setPalmDetected(false);
      stableFramesRef.current = 0;
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [onVerified, stopCamera]);

  const startCamera = async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not supported in this browser.');
      const host = window.location.hostname;
      if (!window.isSecureContext && host !== 'localhost' && host !== '127.0.0.1') throw new Error('Camera access requires HTTPS or http://localhost:3000.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } }, audio: false });
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      stableFramesRef.current = 0;
      verifiedRef.current = false;
      setVerified(false);
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') setError('Camera permission was denied. Allow camera access and refresh the page.');
      else if (err instanceof DOMException && err.name === 'NotReadableError') setError('The camera is busy in another application. Close it and try again.');
      else setError(err instanceof Error ? err.message : 'Unable to access the camera.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-ink">
        <video ref={videoRef} playsInline muted className={`h-full w-full -scale-x-100 object-cover ${cameraActive ? 'block' : 'hidden'}`} />
        <canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full ${cameraActive ? 'block' : 'hidden'}`} />
        {!cameraActive && (
          <div className="flex h-full items-center justify-center p-5 text-center text-sm text-soft-blue/80">
            {modelState === 'loading'
              ? 'Loading the optional hand-landmark model…'
              : modelState === 'error'
                ? 'Hand model failed to load.'
                : verified
                  ? 'Optional hand gesture demo finished. Visual demo only — not identity verification.'
                  : 'Show an open hand for the optional 8-point landmark demo (not identity verification).'}
          </div>
        )}
        {cameraActive && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-ink/80 px-3 py-2 text-xs text-white backdrop-blur">
            {palmDetected ? 'Open hand seen · hold steady (gesture cue demo)' : 'Show your open hand'}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className={verified ? 'font-semibold text-teal-strong' : palmDetected ? 'font-semibold text-brand-strong' : 'text-muted'}>
          {verified
            ? '✓ Hand-landmark gesture cue detected — experimental demo (not verification)'
            : palmDetected
              ? '8 hand landmarks visible'
              : 'Waiting for hand'}
        </span>
        <span className="text-muted">{modelState === 'ready' ? 'Local model ready' : modelState}</span>
      </div>
      {error && <div className="rounded-lg border border-error/25 bg-red-50 p-3 text-sm text-error">{error}</div>}
      {!verified && (
        <button
          type="button"
          disabled={disabled || modelState !== 'ready' || cameraActive}
          onClick={startCamera}
          className="w-full rounded-xl border border-teal/25 bg-soft-teal py-3 text-sm font-semibold text-teal-strong transition hover:bg-teal/10 disabled:opacity-50"
        >
          {modelState === 'ready' ? 'Start optional hand gesture demo' : 'Loading hand model…'}
        </button>
      )}
    </div>
  );
}
