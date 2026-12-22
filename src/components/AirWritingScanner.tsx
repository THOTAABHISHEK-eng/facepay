'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { useStopCameraWhenHidden } from '@/lib/use-camera-lifecycle';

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
  const mountedRef = useRef(true);
  const cameraActiveRef = useRef(false);
  const startRequestRef = useRef(0);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [status, setStatus] = useState('Write the amount with your index finger');
  const [recognizedAmount, setRecognizedAmount] = useState('');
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
    if (mountedRef.current) setCameraActive(false);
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
            minHandDetectionConfidence: 0.6,
            minHandPresenceConfidence: 0.6,
            minTrackingConfidence: 0.6,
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
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load hand-writing model.');
      }
    }
    loadModel();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      stopCamera();
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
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
      setStatus(`Detected ${amount} FPC. Check the digits, then press “Use amount” to fill the form.`);
    } catch (err) {
      setStatus('Could not read the digits. Press Start to write again, or type the amount manually.');
      setError(err instanceof Error ? err.message : 'Amount recognition failed.');
    } finally {
      recognizingRef.current = false;
      // Recognition is finished (success or failure): no need to keep the camera on.
      stopCamera();
    }
  }, [stopCamera]);

  const scanFrame = useCallback(() => {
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
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      pointsRef.current.forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
      ctx.stroke();
    }
    if (cameraActiveRef.current) rafRef.current = requestAnimationFrame(scanFrame);
    else rafRef.current = null;
  }, [finishGesture, recognizeAmount]);

  const startCamera = async () => {
    const requestId = startRequestRef.current + 1;
    startRequestRef.current = requestId;
    setError(null);
    try {
      const host = window.location.hostname;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not supported in this browser.');
      if (!window.isSecureContext && host !== 'localhost' && host !== '127.0.0.1') {
        throw new Error('Camera requires HTTPS. Open FacePay at http://localhost:3000 or use an HTTPS URL.');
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
      pointsRef.current = [];
      lastPointRef.current = null;
      stillSinceRef.current = null;
      setRecognizedAmount('');
      setStatus(`Write digits, then ${finishLabels[finishGesture]}`);
      setCameraActive(true);
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      if (requestId !== startRequestRef.current) return;
      stopCamera();
      if (!mountedRef.current) return;
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Camera permission was denied. Allow camera access for this site, then refresh the page.');
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setError('No camera was found. Connect a webcam and try again.');
      } else if (err instanceof DOMException && err.name === 'NotReadableError') {
        setError('The camera is busy in another app. Close Zoom, Teams, Camera, or other tabs and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to access camera.');
      }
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

  const confirmAmount = () => {
    if (!recognizedAmount) return;
    onAmountRecognized(recognizedAmount);
    setStatus(`Filled ${recognizedAmount} FPC into the amount field. Check it before continuing.`);
    stopCamera();
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-ink">
        <video ref={videoRef} playsInline muted className={`h-full w-full -scale-x-100 object-cover ${cameraActive ? 'block' : 'hidden'}`} />
        <canvas ref={canvasRef} className={`pointer-events-none absolute inset-0 h-full w-full ${cameraActive ? 'block' : 'hidden'}`} />
        {!cameraActive && (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-soft-blue/80">
            {modelsLoaded ? 'Camera is off. Start the air-writing helper to write an amount.' : 'Loading optional air-writing helper…'}
          </div>
        )}
        {cameraActive && (
          <div className="pointer-events-none absolute left-3 top-3 rounded-xl border border-white/15 bg-ink/85 px-4 py-3 backdrop-blur">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-soft-blue">Detected amount (OCR demo)</p>
            <p className="text-3xl font-extrabold text-white">
              {recognizedAmount || '—'}
              <span className="ml-1 text-sm font-medium text-soft-blue">FPC</span>
            </p>
          </div>
        )}
      </div>
      {cameraActive && (
        <p className="text-xs leading-5 text-muted">
          Camera is active only while writing or recognizing an amount. It stops automatically after recognition, when
          you press Stop, switch tabs, or leave the page.
        </p>
      )}
      <div className="rounded-lg border border-line bg-canvas p-3 text-sm text-muted">{status}</div>
      {error && <div className="rounded-lg border border-error/25 bg-red-50 p-3 text-sm text-error">{error}</div>}
      <div className="flex flex-wrap gap-3">
        {!cameraActive ? (
          <button
            type="button"
            disabled={!modelsLoaded || disabled}
            onClick={() => void startCamera()}
            className="flex-1 rounded-xl border border-line bg-surface py-3 text-sm font-semibold text-ink transition hover:border-brand/35 hover:bg-soft-blue disabled:opacity-50"
          >
            {modelsLoaded ? 'Start air-writing helper' : 'Loading model…'}
          </button>
        ) : (
          <>
            <button type="button" disabled={disabled} onClick={clearWriting} className="rounded-xl border border-line px-4 py-3 text-sm font-semibold text-muted hover:bg-canvas">
              Clear
            </button>
            <button type="button" disabled={disabled} onClick={() => void recognizeAmount()} className="flex-1 rounded-xl border border-line bg-surface py-3 text-sm font-semibold text-ink hover:bg-canvas">
              Recognize Amount
            </button>
            <button type="button" disabled={disabled} onClick={stopCamera} className="rounded-xl border border-line px-4 py-3 text-sm font-semibold text-muted hover:bg-canvas">
              Stop
            </button>
          </>
        )}
      </div>
      {recognizedAmount && (
        <button
          type="button"
          disabled={disabled}
          onClick={confirmAmount}
          className="w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand-strong disabled:opacity-50"
        >
          Use {recognizedAmount} FPC (I checked the digits)
        </button>
      )}
    </div>
  );
}
