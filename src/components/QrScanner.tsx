
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BrowserQRCodeReader,
  type IScannerControls,
} from '@zxing/browser';
import { useStopCameraWhenHidden } from '@/lib/use-camera-lifecycle';
import {
  Alert,
  Card,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';

export default function QrScanner({
  onDetected,
  onClose,
}: {
  onDetected: (text: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserQRCodeReader | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const mountedRef = useRef(true);
  const detectedRef = useRef(false);
  const startRequestRef = useRef(0);

  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState('');

  const stopCamera = useCallback(() => {
    // Cancel any in-flight decodeFromVideoDevice() request as well.
    startRequestRef.current += 1;
    controlsRef.current?.stop();
    controlsRef.current = null;

    const video = videoRef.current;
    if (video) {
      const stream = video.srcObject;
      if (stream instanceof MediaStream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      video.pause();
      video.srcObject = null;
    }

    if (mountedRef.current) {
      setCameraOn(false);
      setStarting(false);
    }
  }, []);

  useStopCameraWhenHidden(stopCamera);

  useEffect(() => {
    mountedRef.current = true;
    readerRef.current = new BrowserQRCodeReader();

    return () => {
      mountedRef.current = false;
      stopCamera();
      readerRef.current = null;
    };
  }, [stopCamera]);

  const startCamera = async () => {
    const requestId = startRequestRef.current + 1;
    startRequestRef.current = requestId;
    setError(null);
    detectedRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser.');
      return;
    }

    const video = videoRef.current;
    const reader = readerRef.current;

    if (!video || !reader) {
      setError('QR scanner is not ready. Please try again.');
      return;
    }

    setStarting(true);

    try {
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        video,
        (result) => {
          if (!result || detectedRef.current) return;

          const value = result.getText().trim();
          if (!value) return;

          detectedRef.current = true;
          stopCamera();
          onDetected(value);
        }
      );

      if (!mountedRef.current || requestId !== startRequestRef.current) {
        controls.stop();
        const stream = video.srcObject;
        if (stream instanceof MediaStream) {
          stream.getTracks().forEach((track) => track.stop());
        }
        video.srcObject = null;
        return;
      }

      controlsRef.current = controls;
      setCameraOn(true);
    } catch (err) {
      if (!mountedRef.current || requestId !== startRequestRef.current) return;
      stopCamera();

      const errorName = err instanceof Error ? err.name : '';

      if (
        errorName === 'NotAllowedError' ||
        errorName === 'SecurityError'
      ) {
        setError(
          'Camera permission was blocked. Allow camera access in your browser settings and try again.'
        );
      } else if (errorName === 'NotFoundError') {
        setError('No available camera was found.');
      } else if (errorName === 'NotReadableError') {
        setError('The camera may already be in use by another application.');
      } else {
        setError(
          'Could not start QR scanning. Please check camera permissions and try again.'
        );
      }
    } finally {
      if (mountedRef.current) {
        setStarting(false);
      }
    }
  };

  const handleManual = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const value = manual.trim();

    if (!value) {
      setError('Paste a FacePay ID or payment link first.');
      return;
    }

    stopCamera();
    onDetected(value);
  };

  return (
    <Card className="space-y-4 border-brand/20 bg-soft-blue/30">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">
            QR reader
          </p>

          <h3 className="mt-1 text-base font-bold text-ink">
            Scan a FacePay QR
          </h3>

          <p className="mt-1 max-w-2xl text-sm leading-5 text-muted">
            Point your camera at a FacePay receive QR or merchant
            request QR. A code only identifies a recipient or request.
            You still review and confirm the payment yourself.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            stopCamera();
            onClose();
          }}
          className={secondaryButtonClass}
        >
          Close
        </button>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="overflow-hidden rounded-xl border border-line bg-canvas">
        <video
          ref={videoRef}
          muted
          playsInline
          className={
            cameraOn
              ? 'aspect-video w-full object-cover'
              : 'hidden'
          }
        />

        {!cameraOn && (
          <div className="flex aspect-video items-center justify-center px-4 text-center text-sm text-muted">
            {starting
              ? 'Starting camera…'
              : 'Camera is off. Start it when you are ready to scan.'}
          </div>
        )}
      </div>

      {cameraOn && (
        <p className="text-xs leading-5 text-muted">
          Camera is active only while scanning a QR code. It stops after a code is detected, when you press Stop camera,
          switch tabs, or leave the page.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {cameraOn ? (
          <button
            type="button"
            onClick={stopCamera}
            className={secondaryButtonClass}
          >
            Stop camera
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startCamera()}
            disabled={starting}
            className={primaryButtonClass}
          >
            {starting ? 'Starting camera…' : 'Start camera'}
          </button>
        )}
      </div>

      <form
        onSubmit={handleManual}
        className="space-y-2 border-t border-line pt-4"
      >
        <label htmlFor="qr-manual-input" className={labelClass}>
          Or paste a FacePay ID or payment link
        </label>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="qr-manual-input"
            value={manual}
            onChange={(event) => setManual(event.target.value)}
            placeholder="FP-XXXXXXXX or FacePay payment link"
            autoComplete="off"
            spellCheck={false}
            className={inputClass}
          />

          <button
            type="submit"
            className={secondaryButtonClass}
          >
            Use this
          </button>
        </div>
      </form>

      <p className="text-xs leading-5 text-muted">
        QR decoding happens locally in this browser. QR content
        identifies a recipient or payment request; it never
        authorizes a payment.
      </p>
    </Card>
  );
}
