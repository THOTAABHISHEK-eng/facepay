'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { appendRecognizedDigit, recognizeDigit, type Point } from '@/lib/airWriteRecognition';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const LIFT_CONFIRMATION_FRAMES = 3;

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export default function AirWriteAmount({ value, onChange, disabled = false }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const scanFrameRef = useRef<() => void>(() => undefined);
  const strokeRef = useRef<Point[]>([]);
  const penDownRef = useRef(false);
  const liftFramesRef = useRef(0);
  const valueRef = useRef(value);
  const changeRef = useRef(onChange);
  const lastPointRef = useRef<Point | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [status, setStatus] = useState('Start the camera, raise only your index finger to write one digit, then lower it to lock.');
  const [error, setError] = useState<string | null>(null);
  const [lastLocked, setLastLocked] = useState<string | null>(null);

  useEffect(() => {
    valueRef.current = value;
    changeRef.current = onChange;
  }, [value, onChange]);

  const stop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    penDownRef.current = false;
    liftFramesRef.current = 0;
    strokeRef.current = [];
    lastPointRef.current = null;
    setDrawing(false);
    setStarting(false);
    setActive(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
        let model: HandLandmarker;
        try {
          model = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: .65,
            minHandPresenceConfidence: .65,
            minTrackingConfidence: .65,
          });
        } catch {
          model = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: .65,
            minHandPresenceConfidence: .65,
            minTrackingConfidence: .65,
          });
        }
        if (cancelled) model.close();
        else {
          modelRef.current = model;
          setLoaded(true);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load the hand model.');
      }
    })();

    return () => {
      cancelled = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      modelRef.current?.close();
      modelRef.current = null;
    };
  }, []);

  const commit = useCallback(() => {
    if (!penDownRef.current) return;
    penDownRef.current = false;
    liftFramesRef.current = 0;
    lastPointRef.current = null;
    setDrawing(false);
    const digit = recognizeDigit(strokeRef.current);
    strokeRef.current = [];

    if (digit) {
      const nextAmount = appendRecognizedDigit(valueRef.current, digit);
      if (nextAmount === null) {
        setStatus('Maximum of 9 digits reached. Clear the amount to start again.');
        return;
      }
      changeRef.current(nextAmount);
      setLastLocked(digit);
      setStatus(`Digit ${digit} locked. Raise your index again for the next digit.`);
    } else {
      setStatus('That stroke was unclear. Try drawing one digit larger; lower the index to lock it, or use the keypad to correct it.');
    }
  }, []);

  const scan = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const model = modelRef.current;

    if (video && canvas && model && video.readyState >= 2) {
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      const context = canvas.getContext('2d');

      if (context) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        const hand = model.detectForVideo(video, performance.now()).landmarks[0];
        if (hand) {
          const indexUp = hand[8].y < hand[6].y;
          const otherFingersDown = [[12, 10], [16, 14], [20, 18]].every(([tip, pip]) => hand[tip].y >= hand[pip].y);

          if (indexUp && otherFingersDown) {
            liftFramesRef.current = 0;
            const raw = { x: 1 - hand[8].x, y: hand[8].y };
            const prior = lastPointRef.current;
            const point = prior
              ? { x: prior.x * .62 + raw.x * .38, y: prior.y * .62 + raw.y * .38 }
              : raw;
            lastPointRef.current = point;
            penDownRef.current = true;
            if (!drawing) {
              setDrawing(true);
              setLastLocked(null);
              setStatus('Writing one digit… lower your index to lock it before writing the next.');
            }
            strokeRef.current.push(point);

            if (strokeRef.current.length > 1) {
              context.strokeStyle = '#fbbf24';
              context.lineWidth = Math.max(4, canvas.width * .007);
              context.lineCap = 'round';
              context.lineJoin = 'round';
              context.beginPath();
              context.moveTo(strokeRef.current[0].x * canvas.width, strokeRef.current[0].y * canvas.height);
              for (const tracePoint of strokeRef.current.slice(1)) {
                context.lineTo(tracePoint.x * canvas.width, tracePoint.y * canvas.height);
              }
              context.stroke();
            }
          } else if (penDownRef.current) {
            liftFramesRef.current += 1;
            if (liftFramesRef.current >= LIFT_CONFIRMATION_FRAMES) commit();
          }
        } else if (penDownRef.current) {
          liftFramesRef.current += 1;
          if (liftFramesRef.current >= LIFT_CONFIRMATION_FRAMES) commit();
        }
      }
    }

    rafRef.current = requestAnimationFrame(() => scanFrameRef.current());
  }, [commit, drawing]);

  useEffect(() => {
    scanFrameRef.current = scan;
  }, [scan]);

  const start = async () => {
    if (starting || active) return;
    setError(null);
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera is not available in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        setStarting(false);
        return;
      }
      video.srcObject = stream;
      await video.play();
      setActive(true);
      setStarting(false);
      rafRef.current = requestAnimationFrame(() => scanFrameRef.current());
    } catch (cause) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStarting(false);
      setError(cause instanceof Error ? cause.message : 'Camera access failed. Allow camera access and retry.');
    }
  };

  const undo = () => {
    changeRef.current(valueRef.current.slice(0, -1));
    setLastLocked(null);
    setStatus('Removed the last locked digit.');
  };

  const clear = () => {
    changeRef.current('');
    setLastLocked(null);
    strokeRef.current = [];
    penDownRef.current = false;
    liftFramesRef.current = 0;
    lastPointRef.current = null;
    setDrawing(false);
    setStatus('Cleared the amount. Write a digit or use the keypad.');
  };

  return (
    <div className="space-y-3">
      <div className="flex min-h-14 items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 p-3" aria-live="polite">
        <span className="mr-1 text-xs uppercase tracking-wider text-slate-400">Locked digits</span>
        {value
          ? value.split('').map((digit, index) => (
            <span key={`${index}-${digit}`} className="flex h-10 w-9 items-center justify-center rounded-md border border-emerald-400/40 bg-emerald-400/10 font-mono text-xl text-emerald-200">{digit}</span>
          ))
          : <span className="text-sm text-slate-500">None yet</span>}
        {lastLocked && <span className="ml-auto text-xs text-emerald-300">Locked: {lastLocked}</span>}
      </div>

      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
        <video ref={videoRef} playsInline muted className={`h-full w-full object-cover -scale-x-100 ${active ? 'block' : 'hidden'}`} />
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${active ? 'block' : 'hidden'}`}
          aria-hidden="true"
        />
        {!active && (
          <div className="flex h-full items-center justify-center p-5 text-center text-sm text-slate-400">
            {loaded ? 'Camera is off. Start it to air-write digits.' : 'Loading hand model…'}
          </div>
        )}
        <div className="absolute left-3 top-3 rounded-lg bg-slate-950/85 px-3 py-2 font-mono text-2xl text-emerald-300">{value || '—'}</div>
      </div>

      <p className="text-sm text-slate-300" aria-live="polite">{status}</p>
      {error && <p className="text-sm text-red-300">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {!active ? (
          <button type="button" disabled={!loaded || disabled || starting} onClick={start} className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm disabled:opacity-50">
            {starting ? 'Starting camera…' : loaded ? 'Start air-writing camera' : 'Loading model…'}
          </button>
        ) : (
          <>
            <button type="button" disabled={disabled || !drawing} onClick={commit} className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200 disabled:opacity-50">Lock digit</button>
            <button type="button" disabled={disabled} onClick={stop} className="rounded-lg border border-slate-700 px-4 py-2 text-sm">Stop camera</button>
          </>
        )}
        <button type="button" disabled={disabled || !value} onClick={undo} className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-50">Undo last digit</button>
        <button type="button" disabled={disabled || !value} onClick={clear} className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-50">Clear</button>
      </div>
      <p className="text-xs leading-5 text-slate-500">Write one digit at a time. Lower or hide your index finger—or tap “Lock digit”—before starting the next stroke. The keypad above remains available to correct the amount.</p>
    </div>
  );
}
