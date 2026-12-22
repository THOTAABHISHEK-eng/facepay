'use client';

import { useEffect, useRef } from 'react';

/**
 * Stops an active camera stream when the page becomes hidden or is unloaded.
 * Cameras are strictly on-demand: returning to the page never restarts them
 * automatically, so the user must press a scanner's Start camera button again.
 */
export function useStopCameraWhenHidden(stopCamera: () => void) {
  const stopRef = useRef(stopCamera);
  stopRef.current = stopCamera;

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') stopRef.current();
    };
    const handlePageHide = () => stopRef.current();

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);
}
