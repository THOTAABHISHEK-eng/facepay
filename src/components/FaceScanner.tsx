'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useStopCameraWhenHidden } from '@/lib/use-camera-lifecycle';

type FaceScannerProps = {
  onCapture: (embedding: number[]) => Promise<void> | void;
  buttonLabel?: string;
  disabled?: boolean;
  samples?: number;
};

function normalizeVector(vec: Float32Array): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq) || 1;
  return Array.from(vec, (v) => v / norm);
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function eyeAspectRatio(points: { x: number; y: number }[]) {
  return (distance(points[1], points[5]) + distance(points[2], points[4])) / (2 * distance(points[0], points[3]));
}

export default function FaceScanner({ onCapture, buttonLabel = 'Capture face', disabled = false, samples = 1 }: FaceScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceApiRef = useRef<typeof import('@vladmandic/face-api') | null>(null);
  const livenessFrameRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const cameraActiveRef = useRef(false);
  const startRequestRef = useRef(0);
  const blinkClosedRef = useRef(false);
  const blinkSeenRef = useRef(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [blinkSeen, setBlinkSeen] = useState(false);
  const [facePresent, setFacePresent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    // Cancel any in-flight getUserMedia()/play() request as well.
    startRequestRef.current += 1;
    cameraActiveRef.current = false;
    if (livenessFrameRef.current !== null) cancelAnimationFrame(livenessFrameRef.current);
    livenessFrameRef.current = null;
    if (streamRef.current) streamRef.current.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    if (mountedRef.current) {
      setCameraActive(false);
      setFacePresent(false);
    }
  }, []);

  useStopCameraWhenHidden(stopCamera);

  const startLivenessLoop = useCallback(() => {
    const tick = async () => {
      if (!cameraActiveRef.current) {
        livenessFrameRef.current = null;
        return;
      }
      const video = videoRef.current;
      const faceapi = faceApiRef.current;
      if (!faceapi || !video || video.readyState < 2) {
        livenessFrameRef.current = requestAnimationFrame(tick);
        return;
      }
      try {
        const detection = await faceapi
          .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 }))
          .withFaceLandmarks();
        if (!cameraActiveRef.current) {
          livenessFrameRef.current = null;
          return;
        }
        setFacePresent(Boolean(detection));
        if (detection) {
          const landmarks = detection.landmarks;
          const ear = (eyeAspectRatio(landmarks.getLeftEye()) + eyeAspectRatio(landmarks.getRightEye())) / 2;
          if (ear < 0.22) blinkClosedRef.current = true;
          if (blinkClosedRef.current && ear >= 0.24) {
            blinkClosedRef.current = false;
            blinkSeenRef.current = true;
            setBlinkSeen(true);
          }
        }
      } catch {
        // The blink cue is a best-effort visual capture cue only; it is not
        // certified liveness proof and never authorizes a payment. The server
        // compares the captured embedding with the enrolled template.
      }
      if (cameraActiveRef.current) livenessFrameRef.current = requestAnimationFrame(tick);
      else livenessFrameRef.current = null;
    };
    livenessFrameRef.current = requestAnimationFrame(tick);
  }, []);

  const startCamera = useCallback(async () => {
    const requestId = startRequestRef.current + 1;
    startRequestRef.current = requestId;
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not supported in this browser.');
      const host = window.location.hostname;
      if (!window.isSecureContext && host !== 'localhost' && host !== '127.0.0.1') {
        throw new Error('Camera requires HTTPS. Open FacePay at http://localhost:3000 or use an HTTPS URL.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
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
      blinkClosedRef.current = false;
      blinkSeenRef.current = false;
      setBlinkSeen(false);
      setCameraActive(true);
      startLivenessLoop();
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
        setError(err instanceof Error ? err.message : 'Unable to access camera. Please allow camera permissions.');
      }
    }
  }, [startLivenessLoop, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    async function loadModels() {
      try {
        const faceapi = await import('@vladmandic/face-api');
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri('/models'),
          faceapi.nets.faceLandmark68Net.loadFromUri('/models'),
          faceapi.nets.faceRecognitionNet.loadFromUri('/models'),
        ]);
        if (!cancelled) {
          faceApiRef.current = faceapi;
          setModelsLoaded(true);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load face recognition models.');
      }
    }
    loadModels();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      stopCamera();
    };
  }, [stopCamera]);

  const handleScan = async () => {
    if (!faceApiRef.current || !videoRef.current || !cameraActiveRef.current) return;
    setScanning(true);
    setError(null);
    try {
      const faceapi = faceApiRef.current;
      const count = Math.max(1, samples);
      const sum = new Float32Array(128);
      for (let s = 0; s < count; s++) {
        if (s > 0) await new Promise((resolve) => setTimeout(resolve, 150));
        if (!cameraActiveRef.current || !videoRef.current) throw new Error('Camera stopped before capture finished.');
        const detection = await faceapi
          .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 }))
          .withFaceLandmarks()
          .withFaceDescriptor();
        if (!detection) throw new Error('No face detected. Center your face in the outline and try again.');
        for (let i = 0; i < 128; i++) sum[i] += detection.descriptor[i];
      }
      await onCapture(normalizeVector(sum));
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'Face scan failed.');
    } finally {
      // Capture attempt is finished (success or failure): turn the camera off.
      stopCamera();
      if (mountedRef.current) setScanning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-ink">
        <video ref={videoRef} playsInline muted className={`h-full w-full -scale-x-100 object-cover ${cameraActive ? 'block' : 'hidden'}`} />
        {!cameraActive && (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-soft-blue/80">
            {modelsLoaded ? 'Camera is off. Start the camera to scan your face.' : 'Loading face recognition models…'}
          </div>
        )}
        {cameraActive && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3">
            <svg viewBox="0 0 220 300" className={`h-64 w-48 transition ${facePresent ? 'text-soft-teal' : 'text-soft-blue/80'}`} aria-hidden="true">
              <path d="M110 10 C58 10 27 55 27 125 C27 197 60 277 110 290 C160 277 193 197 193 125 C193 55 162 10 110 10 Z" fill="none" stroke="currentColor" strokeWidth="4" strokeDasharray="9 5" />
            </svg>
            <div className="rounded-full bg-ink/80 px-3 py-1 text-xs text-white backdrop-blur">
              {facePresent
                ? blinkSeen
                  ? 'Blink cue seen (visual cue only)'
                  : 'Face centered · hold still and blink naturally'
                : 'Place your face inside the face outline'}
            </div>
          </div>
        )}
      </div>
      {cameraActive && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className={facePresent ? 'font-semibold text-teal-strong' : 'text-muted'}>
            {facePresent ? '● Face detected' : '○ Searching for face'}
          </span>
          <span className={blinkSeen ? 'font-semibold text-teal-strong' : 'text-muted'}>
            {blinkSeen ? 'Blink cue seen (visual cue only)' : 'Blink cue pending (visual cue only)'}
          </span>
        </div>
      )}
      {cameraActive && (
        <p className="text-xs leading-5 text-muted">
          Camera is active only for this face capture. It stops automatically after capture, when you press Stop, switch
          tabs, or leave the page.
        </p>
      )}
      {error && <div className="rounded-lg border border-error/25 bg-red-50 p-3 text-sm text-error">{error}</div>}
      <div className="flex gap-3">
        {!cameraActive ? (
          <button
            type="button"
            disabled={!modelsLoaded || disabled}
            onClick={() => void startCamera()}
            className="flex-1 rounded-xl border border-line bg-surface py-3 text-sm font-semibold text-ink transition hover:border-brand/35 hover:bg-soft-blue disabled:opacity-50"
          >
            {modelsLoaded ? 'Start face camera' : 'Loading models…'}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={scanning || disabled}
              onClick={() => void handleScan()}
              className="flex-1 rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand-strong disabled:opacity-50"
            >
              {scanning ? 'Scanning...' : buttonLabel}
            </button>
            <button
              type="button"
              disabled={scanning}
              onClick={stopCamera}
              className="rounded-xl border border-line px-4 py-3 text-sm font-semibold text-muted hover:bg-canvas"
            >
              Stop
            </button>
          </>
        )}
      </div>
    </div>
  );
}
