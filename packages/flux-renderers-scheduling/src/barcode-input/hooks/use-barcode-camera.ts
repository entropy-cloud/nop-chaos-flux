import { useRef, useState, useEffect, useCallback } from 'react';
import { t } from '@nop-chaos/flux-i18n';
import { checkCameraAvailability } from '../utils/camera-utils.js';
import { barcodeMediaIO } from '../utils/barcode-media-io.js';

interface BarcodeCameraState {
  isActive: boolean;
  error: string | null;
}

interface UseBarcodeCameraOptions {
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  videoConstraints?: MediaTrackConstraints;
}

interface UseBarcodeCameraReturn {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isActive: boolean;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
}

function setVideoSrcObject(el: HTMLVideoElement | null, stream: MediaStream | null): void {
  if (el) {
    el.srcObject = stream;
  }
}

export function useBarcodeCamera(options?: UseBarcodeCameraOptions): UseBarcodeCameraReturn {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const videoRef = options?.videoRef ?? internalRef;
  const streamRef = useRef<MediaStream | null>(null);
  const activeVideoRef = useRef<HTMLVideoElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const optionsRef = useRef(options);
  const [state, setState] = useState<BarcodeCameraState>({ isActive: false, error: null });

  const stop = useCallback(() => {
    abortRef.current?.abort();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setVideoSrcObject(activeVideoRef.current ?? videoRef.current, null);
    activeVideoRef.current = null;
    setState({ isActive: false, error: null });
  }, [videoRef]);

  const start = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const signal = controller.signal;

    setState({ isActive: false, error: null });

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      if (signal.aborted) return;

      const currentOptions = optionsRef.current;
      const stream = await barcodeMediaIO().getUserMedia({
        video: currentOptions?.videoConstraints ?? {
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      if (signal.aborted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      const videoEl = videoRef.current;
      if (videoEl) {
        activeVideoRef.current = videoEl;
        setVideoSrcObject(videoEl, stream);
        await videoEl.play();
      }

      if (signal.aborted) {
        if (streamRef.current === stream) {
          streamRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        if (activeVideoRef.current && activeVideoRef.current.srcObject === stream) {
          setVideoSrcObject(activeVideoRef.current, null);
          activeVideoRef.current = null;
        }
        return;
      }

      setState({ isActive: true, error: null });
    } catch (err: any) {
      if (signal.aborted) return;
      console.warn('[useBarcodeCamera] getUserMedia failed:', err.name, err.message);
      const message = err.name === 'NotAllowedError'
        ? t('flux.barcode.cameraPermissionDenied')
        : err.name === 'NotFoundError'
          ? t('flux.barcode.cameraNotFound')
          : t('flux.barcode.cameraError', { message: err.message });
      setState({ isActive: false, error: message });
    }
  }, [videoRef]);

  useEffect(() => {
    optionsRef.current = options;
  });

  useEffect(() => {
    checkCameraAvailability();
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setVideoSrcObject(activeVideoRef.current, null);
      activeVideoRef.current = null;
    };
  }, []);

  return {
    videoRef,
    isActive: state.isActive,
    error: state.error,
    start,
    stop,
  };
}
