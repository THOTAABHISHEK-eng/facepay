'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ScannerHudOverlay } from '@/components/AnimatedPrimitives';
import { loadSharedFaceApi } from '@/lib/biometric-models';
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

/** Consecutive detected frames required before automatic capture starts (at ~5 FPS). */
const AUTO_CAPTURE_STABLE_FRAMES = 4;
/** Throttle continuous detection to ~5 FPS to reduce CPU and battery usage. */
const DETECTION_INTERVAL_MS = 200;

export default function FaceScanner({ onCapture, buttonLabel = 'Start face scan', disabled = false, samples = 1 }: FaceScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceApiRef = useRef<typeof import('@vladmandic/face-api') | null>(null);
  const livenessFrameRef = useRef<number | null>(null);
  const lastDetectionRef = useRef(0);
  const mountedRef = useRef(true);
  const cameraActiveRef = useRef(false);
  const startRequestRef = useRef(0);
  const blinkClosedRef = useRef(false);
  const blinkSeenRef = useRef(false);
  const stableFaceFramesRef = useRef(0);
  const scanningRef = useRef(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [blinkSeen, setBlinkSeen] = useState(false);
  const [facePresent, setFacePresent] = useState(false);
  const [multipleFaces, setMultipleFaces] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    // Cancel any in-flight getUserMedia()/play() request as well.
    startRequestRef.current += 1;
    cameraActiveRef.current = false;
    stableFaceFramesRef.current = 0;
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
      setMultipleFaces(false);
    }
  }, []);

  useStopCameraWhenHidden(stopCamera);

  const handleScan = useCallback(async () => {
    if (!faceApiRef.current || !videoRef.current || !cameraActiveRef.current || scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    setError(null);
    try {
      const faceapi = faceApiRef.current;
      const count = Math.max(1, samples);
      const sum = new Float32Array(128);
      for (let s = 0; s < count; s++) {
        if (s > 0) await new Promise((resolve) => setTimeout(resolve, 150));
        if (!cameraActiveRef.current || !videoRef.current) throw new Error('Camera stopped before capture finished.');
        const detections = await faceapi
          .detectAllFaces(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
          .withFaceLandmarks()
          .withFaceDescriptors();
        if (detections.length === 0) throw new Error('No face detected. Center your face in the outline and try again.');
        if (detections.length > 1) throw new Error('Multiple faces detected. Make sure only your face is visible.');
        const detection = detections[0];
        for (let i = 0; i < 128; i++) sum[i] += detection.descriptor[i];
      }
      await onCapture(normalizeVector(sum));
    } catch (err) {
      if (mountedRef.current) setError(err instanceof Error ? err.message : 'Face scan failed.');
    } finally {
      // Capture attempt is finished (success or failure): turn the camera off.
      scanningRef.current = false;
      stopCamera();
      if (mountedRef.current) setScanning(false);
    }
  }, [onCapture, samples, stopCamera]);

  const startLivenessLoop = useCallback(() => {
    const tick = async (now: number) => {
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
      if (now - lastDetectionRef.current < DETECTION_INTERVAL_MS) {
        livenessFrameRef.current = requestAnimationFrame(tick);
        return;
      }
      lastDetectionRef.current = now;
      try {
        const detections = await faceapi
          .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 }))
          .withFaceLandmarks();
        if (!cameraActiveRef.current) {
          livenessFrameRef.current = null;
          return;
        }
        if (scanningRef.current) {
          livenessFrameRef.current = null;
          return;
        }
        const multi = detections.length > 1;
        setMultipleFaces(multi);
        const present = detections.length === 1;
        setFacePresent(present);
        if (present) {
          const landmarks = detections[0].landmarks;
          const ear = (eyeAspectRatio(landmarks.getLeftEye()) + eyeAspectRatio(landmarks.getRightEye())) / 2;
          if (ear < 0.22) blinkClosedRef.current = true;
          if (blinkClosedRef.current && ear >= 0.24) {
            blinkClosedRef.current = false;
            blinkSeenRef.current = true;
            setBlinkSeen(true);
          }
          stableFaceFramesRef.current += 1;
          if (stableFaceFramesRef.current >= AUTO_CAPTURE_STABLE_FRAMES) {
            stableFaceFramesRef.current = 0;
            void handleScan();
            livenessFrameRef.current = null;
            return;
          }
        } else {
          stableFaceFramesRef.current = 0;
        }
      } catch {
        stableFaceFramesRef.current = 0;
      }
      if (cameraActiveRef.current && !scanningRef.current) livenessFrameRef.current = requestAnimationFrame(tick);
      else livenessFrameRef.current = null;
    };
    lastDetectionRef.current = 0;
    livenessFrameRef.current = requestAnimationFrame(tick);
  }, [handleScan]);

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
      scanningRef.current = false;
      stableFaceFramesRef.current = 0;
      blinkClosedRef.current = false;
      blinkSeenRef.current = false;
      setScanning(false);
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
        const faceapi = await loadSharedFaceApi();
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

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-ink">
        <video ref={videoRef} playsInline muted className={`h-full w-full -scale-x-100 object-cover ${cameraActive ? 'block' : 'hidden'}`} />
        {!cameraActive && (
          <div className="flex h-full items-center justify-center p-6 text-center text-sm text-soft-blue/80">
            {modelsLoaded ? 'Camera is off. Press Start face scan to scan automatically.' : 'Loading face recognition models…'}
          </div>
        )}
        {cameraActive && (
          <>
            <ScannerHudOverlay
              active={cameraActive}
              detected={facePresent && !multipleFaces}
              scanning={scanning}
              hasError={multipleFaces || Boolean(error)}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
              <div className="rounded-full border border-white/15 bg-black/75 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md">
                {scanning
                  ? 'Capturing face and verifying…'
                  : multipleFaces
                    ? 'Multiple faces detected · show only your face'
                    : facePresent
                      ? 'Face locked · hold still, scanning…'
                      : 'Place your face inside the reticle'}
              </div>
            </div>
          </>
        )}
      </div>
      {cameraActive && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className={facePresent ? 'font-semibold text-teal-strong' : 'text-muted'}>
            {scanning ? '● Capturing face…' : facePresent ? '● Face detected · hold still' : '○ Searching for face'}
          </span>
          <span className={blinkSeen ? 'font-semibold text-teal-strong' : 'text-muted'}>
            {blinkSeen ? 'Blink cue seen (visual cue only)' : 'Auto-capture is on'}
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
            {modelsLoaded ? buttonLabel : 'Loading models…'}
          </button>
        ) : (
          <button
            type="button"
            disabled={scanning}
            onClick={stopCamera}
            className="w-full rounded-xl border border-line px-4 py-3 text-sm font-semibold text-muted transition hover:bg-canvas disabled:opacity-50"
          >
            {scanning ? 'Scanning automatically…' : 'Stop camera'}
          </button>
        )}
      </div>
    </div>
  );
}
