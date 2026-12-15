'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export const HAND_GESTURES = [
  { id: 'open_palm', label: 'Open palm' },
  { id: 'fist', label: 'Closed fist' },
  { id: 'thumbs_up', label: 'Thumbs up' },
  { id: 'peace', label: 'Two-finger / peace' },
] as const;
export type HandGestureId = (typeof HAND_GESTURES)[number]['id'];

export type HandCapture = { gesture: HandGestureId; embedding: number[] };

type Props = {
  onCapture: (capture: HandCapture) => Promise<void> | void;
  disabled?: boolean;
  buttonLabel?: string;
};

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const PALM_POINTS = [0, 1, 5, 9, 13, 17, 4, 8];

type Point = { x: number; y: number; z?: number };

function getPose(hand: Point[]): HandGestureId | null {
  const extended = ([8, 12, 16, 20] as const).map((tip) => hand[tip].y < hand[tip - 2].y);
  const thumbOpen = Math.hypot(hand[4].x - hand[0].x, hand[4].y - hand[0].y) > Math.hypot(hand[3].x - hand[0].x, hand[3].y - hand[0].y) * 1.12;
  const count = extended.filter(Boolean).length;
  if (count === 4 && thumbOpen) return 'open_palm';
  if (count === 0 && !thumbOpen) return 'fist';
  if (count === 0 && thumbOpen) return 'thumbs_up';
  if (extended[0] && extended[1] && !extended[2] && !extended[3]) return 'peace';
  return null;
}

function palmEmbedding(hand: Point[]) {
  const wrist = hand[0];
  const scale = Math.hypot(hand[9].x - wrist.x, hand[9].y - wrist.y) || 1;
  return PALM_POINTS.flatMap((index) => [
    (hand[index].x - wrist.x) / scale,
    (hand[index].y - wrist.y) / scale,
  ]);
}

export default function HandBiometricCapture({ onCapture, disabled = false, buttonLabel = 'Capture hand pose' }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const latestRef = useRef<{ pose: HandGestureId | null; embedding: number[] } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(false);
  const [pose, setPose] = useState<HandGestureId | null>(null);
  const [selected, setSelected] = useState<HandGestureId>('open_palm');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
    setPose(null);
    latestRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
        const model = await HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO', numHands: 1,
          minHandDetectionConfidence: 0.7, minHandPresenceConfidence: 0.7, minTrackingConfidence: 0.7,
        });
        if (cancelled) model.close();
        else { landmarkerRef.current = model; setLoaded(true); }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load the hand landmark model.');
      }
    })();
    return () => { cancelled = true; stop(); landmarkerRef.current?.close(); };
  }, [stop]);

  const scan = useCallback(() => {
    const video = videoRef.current;
    const model = landmarkerRef.current;
    if (video && model && video.readyState >= 2) {
      const result = model.detectForVideo(video, performance.now());
      if (result.landmarks[0]) {
        const hand = result.landmarks[0];
        const detectedPose = getPose(hand);
        setPose(detectedPose);
        latestRef.current = { pose: detectedPose, embedding: palmEmbedding(hand) };
      } else {
        setPose(null);
        latestRef.current = null;
      }
    }
    // Intentional self-scheduling camera frame loop; stop() cancels the pending frame.
    // eslint-disable-next-line react-hooks/immutability
    rafRef.current = requestAnimationFrame(scan);
  }, []);

  const start = async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera is not available in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false });
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setActive(true);
      rafRef.current = requestAnimationFrame(scan);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Camera access failed. Allow camera access and retry.');
    }
  };

  const capture = async () => {
    const current = latestRef.current;
    if (!current || current.pose !== selected) {
      setError(`Show the ${HAND_GESTURES.find((item) => item.id === selected)?.label.toLowerCase()} pose clearly before capturing.`);
      return;
    }
    setBusy(true);
    setError(null);
    try { await onCapture({ gesture: selected, embedding: current.embedding }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save or verify this hand pose.'); }
    finally { setBusy(false); }
  };

  const selectedLabel = HAND_GESTURES.find((item) => item.id === selected)?.label;
  return (
    <div className="space-y-3">
      <label className="block text-sm text-slate-300">Pose to capture
        <select value={selected} disabled={disabled || busy} onChange={(event) => setSelected(event.target.value as HandGestureId)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-white">
          {HAND_GESTURES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
        <video ref={videoRef} playsInline muted className={`h-full w-full object-cover -scale-x-100 ${active ? 'block' : 'hidden'}`} />
        {!active && <div className="flex h-full items-center justify-center p-5 text-center text-sm text-slate-400">{loaded ? 'Camera is off. Start it to capture a hand pose.' : 'Loading hand landmark model…'}</div>}
        {active && <div className="absolute inset-x-3 bottom-3 rounded-lg bg-slate-950/85 px-3 py-2 text-center text-sm"><span className={pose === selected ? 'text-emerald-300' : 'text-amber-300'}>{pose ? `${HAND_GESTURES.find((item) => item.id === pose)?.label} detected` : 'Show a clear hand pose'}</span></div>}
      </div>
      <p className="text-xs leading-5 text-slate-500">This checks a hand pose against the account’s saved landmark template. It is experimental pose matching, not a validated identity biometric.</p>
      {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}
      <div className="flex gap-3">
        {!active ? <button type="button" disabled={!loaded || disabled || busy} onClick={start} className="flex-1 rounded-lg border border-slate-700 bg-slate-800 py-3 text-sm font-semibold disabled:opacity-50">{loaded ? 'Start hand camera' : 'Loading model…'}</button> : <button type="button" disabled={disabled || busy || pose !== selected} onClick={capture} className="flex-1 rounded-lg bg-emerald-400 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">{busy ? 'Working…' : buttonLabel}</button>}
        {active && <button type="button" disabled={busy} onClick={stop} className="rounded-lg border border-slate-700 px-4 text-sm text-slate-300">Stop</button>}
      </div>
      <p className="text-xs text-slate-500">Selected: {selectedLabel}</p>
    </div>
  );
}
