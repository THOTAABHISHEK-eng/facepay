'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type FaceScannerProps = {
  onCapture: (embedding: number[]) => Promise<void> | void;
  buttonLabel?: string;
  autoStart?: boolean;
  disabled?: boolean;
  samples?: number;
};

function normalizeVector(vec: Float32Array): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq) || 1;
  return Array.from(vec, (v) => v / norm);
}

export default function FaceScanner({
  onCapture,
  buttonLabel = 'Scan Face',
  autoStart = false,
  disabled = false,
  samples = 1,
}: FaceScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceApiRef = useRef<typeof import('@vladmandic/face-api') | null>(null);

  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to access camera. Please allow camera permissions.'
      );
    }
  }, []);

  useEffect(() => {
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
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load face recognition models.');
        }
      }
    }
    loadModels();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (autoStart && modelsLoaded && !cameraActive) {
      startCamera();
    }
  }, [autoStart, modelsLoaded, cameraActive, startCamera]);

  const handleScan = async () => {
    if (!faceApiRef.current || !videoRef.current || !cameraActive) return;
    setScanning(true);
    setError(null);

    try {
      const faceapi = faceApiRef.current;
      const count = Math.max(1, samples);
      const sum = new Float32Array(128);

      for (let s = 0; s < count; s++) {
        if (s > 0) {
          await new Promise((r) => setTimeout(r, 150));
        }
        const detection = await faceapi
          .detectSingleFace(
            videoRef.current,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 })
          )
          .withFaceLandmarks()
          .withFaceDescriptor();

        if (!detection) {
          throw new Error('No face detected. Center your face in good lighting and try again.');
        }

        for (let i = 0; i < 128; i++) {
          sum[i] += detection.descriptor[i];
        }
      }

      const embedding = normalizeVector(sum);
      await onCapture(embedding);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Face scan failed.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-xl border border-slate-700 bg-slate-950 aspect-[4/3] flex items-center justify-center">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover -scale-x-100 ${cameraActive ? 'block' : 'hidden'}`}
        />
        {!cameraActive && (
          <div className="p-6 text-center text-sm text-slate-400">
            {modelsLoaded
              ? 'Camera is off. Click "Start Camera" to scan.'
              : 'Loading face recognition models...'}
          </div>
        )}
        {cameraActive && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-44 w-36 rounded-2xl border-2 border-cyan-400/60" />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex gap-3">
        {!cameraActive ? (
          <button
            type="button"
            disabled={!modelsLoaded || disabled}
            onClick={startCamera}
            className="flex-1 rounded-lg border border-slate-700 bg-slate-800 py-3 text-sm font-semibold text-white transition hover:border-cyan-500 disabled:opacity-50"
          >
            {modelsLoaded ? 'Start Camera' : 'Loading Models...'}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={scanning || disabled}
              onClick={handleScan}
              className="flex-1 rounded-lg bg-cyan-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              {scanning ? 'Scanning...' : buttonLabel}
            </button>
            <button
              type="button"
              disabled={scanning}
              onClick={stopCamera}
              className="rounded-lg border border-slate-700 px-4 py-3 text-sm text-slate-300 hover:bg-slate-800"
            >
              Stop
            </button>
          </>
        )}
      </div>
    </div>
  );
}
