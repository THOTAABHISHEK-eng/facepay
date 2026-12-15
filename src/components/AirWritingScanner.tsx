'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export type FinishGesture = 'thumbs_up' | 'closed_fist' | 'hold_still';

type Point = { x: number; y: number; time: number };

type AirWritingScannerProps = {
  finishGesture: FinishGesture;
  onAmountRecognized: (amount: string) => void;
  disabled?: boolean;
};

const MODEL_URL = '/models/hand_landmarker.task';
const WASM_URL = '/mediapipe/wasm';

function isFingerExtended(hand: { x: number; y: number }[], tip: number, pip: number) {
  return hand[tip].y < hand[pip].y;
}

function getFinishGesture(hand: { x: number; y: number }[], handedness: string): FinishGesture | null {
  const fingersFolded = [8, 12, 16, 20].every((tip) => !isFingerExtended(hand, tip, tip - 2));
  const thumbOpen = handedness === 'Left' ? hand[4].x > hand[3].x : hand[4].x < hand[3].x;
  const thumbsUp = hand[4].y < hand[3].y && fingersFolded;
  if (thumbsUp) return 'thumbs_up';
  if (fingersFolded && !thumbOpen) return 'closed_fist';
  return null;
}

const finishLabels: Record<FinishGesture, string> = {
  thumbs_up: 'thumbs-up',
  closed_fist: 'closed fist',
  hold_still: 'hold hand still',
};

export default function AirWritingScanner({ finishGesture, onAmountRecognized, disabled = false }: AirWritingScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const pointsRef = useRef<Point[]>([]);
  const lastPointRef = useRef<Point | null>(null);
  const stillSinceRef = useRef<number | null>(null);
  const recognizingRef = useRef(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [status, setStatus] = useState('Write the amount with your index finger');
  const [recognizedAmount, setRecognizedAmount] = useState('');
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
          landmarker = await HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6 });
        } catch {
          landmarker = await HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.55 });
        }
        if (!cancelled) {
          landmarkerRef.current = landmarker;
          setModelsLoaded(true);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load hand-writing model.');
      }
    }
    loadModel();
    return () => {
      cancelled = true;
      stopCamera();
      landmarkerRef.current?.close();
    };
  }, [stopCamera]);

  const recognizeAmount = useCallback(async () => {
    if (recognizingRef.current || pointsRef.current.length < 12) return;
    recognizingRef.current = true;
    setStatus('Recognizing your written amount...');
    try {
      const points = pointsRef.current;
      const minX = Math.min(...points.map((p) => p.x));
      const maxX = Math.max(...points.map((p) => p.x));
      const minY = Math.min(...points.map((p) => p.y));
      const maxY = Math.max(...points.map((p) => p.y));
      const ocrCanvas = document.createElement('canvas');
      ocrCanvas.width = 900;
      ocrCanvas.height = 360;
      const ctx = ocrCanvas.getContext('2d');
      if (!ctx) throw new Error('Unable to prepare handwriting canvas.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, ocrCanvas.width, ocrCanvas.height);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const scale = Math.min(760 / Math.max(1, maxX - minX), 260 / Math.max(1, maxY - minY));
      const offsetX = (ocrCanvas.width - (maxX - minX) * scale) / 2 - minX * scale;
      const offsetY = (ocrCanvas.height - (maxY - minY) * scale) / 2 - minY * scale;
      ctx.beginPath();
      points.forEach((point, index) => {
        const x = point.x * scale + offsetX;
        const y = point.y * scale + offsetY;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      const { createWorker } = await import('tesseract.js');
      const worker = await createWorker('eng');
      await worker.setParameters({ tessedit_char_whitelist: '0123456789', psm: 7 });
      const { data } = await worker.recognize(ocrCanvas);
      await worker.terminate();
      const amount = (data.text.match(/\d/g) || []).join('').replace(/^0+(?=\d)/, '').slice(0, 9);
      if (!amount || Number(amount) <= 0) throw new Error('No amount detected. Please rewrite the digits clearly.');
      setRecognizedAmount(amount);
      setStatus(`Detected ${amount} FPC. Confirm or rewrite the amount.`);
      onAmountRecognized(amount);
    } catch (err) {
      setStatus('Could not read the digits. Press Clear and write again.');
      setError(err instanceof Error ? err.message : 'Amount recognition failed.');
    } finally {
      recognizingRef.current = false;
    }
  }, [onAmountRecognized]);

  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !canvas || !landmarker || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(scanFrame);
      return;
    }
    const width = video.clientWidth || 640;
    const height = video.clientHeight || 480;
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
      const handedness = detection.handedness[0]?.[0]?.categoryName || 'Right';
      const indexExtended = isFingerExtended(hand, 8, 6);
      const finish = getFinishGesture(hand, handedness);
      const tip = { x: (1 - hand[8].x) * width, y: hand[8].y * height, time: Date.now() };
      if (indexExtended && !finish) {
        const previous = lastPointRef.current;
        if (!previous || Math.hypot(tip.x - previous.x, tip.y - previous.y) > 3) {
          pointsRef.current.push(tip);
          lastPointRef.current = tip;
          stillSinceRef.current = null;
        } else if (finishGesture === 'hold_still' && pointsRef.current.length > 12) {
          stillSinceRef.current ||= Date.now();
          if (Date.now() - stillSinceRef.current > 1000) void recognizeAmount();
        }
        setStatus(`Writing... finish with ${finishLabels[finishGesture]}`);
      } else if (finish === finishGesture) {
        void recognizeAmount();
        setStatus(`Finishing with ${finishLabels[finishGesture]}...`);
      }
    }
    if (pointsRef.current.length > 1) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      pointsRef.current.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
      ctx.stroke();
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [finishGesture, recognizeAmount]);

  const startCamera = async () => {
    setError(null);
    try {
      const host = window.location.hostname;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not supported in this browser.');
      if (!window.isSecureContext && host !== 'localhost' && host !== '127.0.0.1') throw new Error('Camera requires HTTPS. Open FacePay at http://localhost:3000 or use an HTTPS URL.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      pointsRef.current = [];
      lastPointRef.current = null;
      setRecognizedAmount('');
      setStatus(`Write digits, then ${finishLabels[finishGesture]}`);
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') setError('Camera permission was denied. Allow camera access for this site, then refresh the page.');
      else if (err instanceof DOMException && err.name === 'NotFoundError') setError('No camera was found. Connect a webcam and try again.');
      else if (err instanceof DOMException && err.name === 'NotReadableError') setError('The camera is busy in another app. Close Zoom, Teams, Camera, or other tabs and try again.');
      else setError(err instanceof Error ? err.message : 'Unable to access camera.');
    }
  };

  const clearWriting = () => {
    pointsRef.current = [];
    lastPointRef.current = null;
    stillSinceRef.current = null;
    setRecognizedAmount('');
    setStatus(`Write digits, then ${finishLabels[finishGesture]}`);
    setError(null);
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-amber-400/30 bg-slate-950">
        <video ref={videoRef} playsInline muted className={`h-full w-full object-cover -scale-x-100 ${cameraActive ? 'block' : 'hidden'}`} />
        <canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full ${cameraActive ? 'block' : 'hidden'}`} />
        {!cameraActive && <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-400">{modelsLoaded ? 'Start the camera and write an amount in the air.' : 'Loading air-writing model...'}</div>}
        {cameraActive && <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-amber-300/40 bg-slate-950/80 px-4 py-3 backdrop-blur"><p className="text-[10px] uppercase tracking-widest text-amber-300">Detected amount</p><p className="text-3xl font-extrabold text-white">{recognizedAmount || '—'}<span className="ml-1 text-sm font-medium text-amber-300">FPC</span></p></div>}
      </div>
      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-sm text-slate-300">{status}</div>
      {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
      <div className="flex gap-3">
        {!cameraActive ? <button type="button" disabled={!modelsLoaded || disabled} onClick={startCamera} className="flex-1 rounded-lg border border-slate-700 bg-slate-800 py-3 text-sm font-semibold text-white hover:border-amber-400 disabled:opacity-50">{modelsLoaded ? 'Start Air-Writing' : 'Loading Model...'}</button> : <><button type="button" disabled={disabled} onClick={clearWriting} className="rounded-lg border border-slate-700 px-4 py-3 text-sm text-slate-300 hover:bg-slate-800">Clear</button><button type="button" disabled={disabled} onClick={() => void recognizeAmount()} className="flex-1 rounded-lg bg-amber-400 py-3 text-sm font-bold text-slate-950 hover:bg-amber-300">Recognize Amount</button><button type="button" disabled={disabled} onClick={stopCamera} className="rounded-lg border border-slate-700 px-4 py-3 text-sm text-slate-300 hover:bg-slate-800">Stop</button></>}
      </div>
    </div>
  );
}
