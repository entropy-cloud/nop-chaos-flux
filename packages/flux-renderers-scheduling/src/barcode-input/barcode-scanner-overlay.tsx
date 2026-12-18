import type { ReactNode } from 'react';
import { useEffect, useState, useRef, useSyncExternalStore, useEffectEvent } from 'react';
import { createPortal } from 'react-dom';
import { Button, Spinner, cn, usePortalContainer } from '@nop-chaos/ui';
import { X, Flashlight, FlashlightOff, ScanLine, Check, XCircle, Trash2 } from 'lucide-react';
import { t } from '@nop-chaos/flux-i18n';
import { useBarcodeCamera } from './hooks/use-barcode-camera.js';
import { useBarcodeDetect } from './hooks/use-barcode-detect.js';
import { useBarcodeTorch } from './hooks/use-barcode-torch.js';
import { prepareWasm } from './utils/prepare-wasm-utils.js';
import type { WasmFetcher } from './utils/prepare-wasm-utils.js';
import { createBarcodeQueueStore, enqueueItem, dequeueItem, clearQueue, markSubmitted, getPending, getAllItems } from './utils/barcode-queue-utils.js';
import type { BarcodeFormat, BarcodeDetectResult } from './barcode-input.types.js';
import { useFocusTrap } from '../shared/hooks/use-focus-trap.js';
import { barcodeMediaIO } from './utils/barcode-media-io.js';

// R3-U3: resolved inside the component — module-scope t() freezes the locale
// at module-init time and survives runtime language switches.
function statusMessages() {
  return {
    recognizing: t('flux.barcode.recognizing'),
    retry: t('flux.barcode.recognitionFailed'),
  };
}

interface BarcodeScannerOverlayProps {
  open: boolean;
  onClose: () => void;
  onScan: (result: BarcodeDetectResult) => void;
  onScanError?: (error: string) => void;
  formats?: BarcodeFormat[];
  scanInterval?: number;
  torchButton?: boolean;
  wasmUrl?: string;
  /** INV-1: injected fetcher backed by RendererEnv (never browser fetch). */
  wasmFetcher?: WasmFetcher;
  batchMode?: boolean;
  continuousScan?: boolean;
  autoSubmit?: boolean;
  onSubmitForm?: () => void;
  /**
   * G4-R2-视角4-01 (plan 485 Phase 2): scan validation failures detected by
   * the parent are surfaced INSIDE the overlay — the field-level error region
   * renders underneath this fixed z-50 surface and would never be seen while
   * scanning. Rendered as a visible destructive band (role=alert announces it).
   */
  validationError?: string | null;
  children?: ReactNode;
}

function subscribeOnline(onStoreChange: () => void) {
  window.addEventListener('online', onStoreChange);
  window.addEventListener('offline', onStoreChange);
  return () => {
    window.removeEventListener('online', onStoreChange);
    window.removeEventListener('offline', onStoreChange);
  };
}

function getOnlineSnapshot() {
  return barcodeMediaIO().isOnline();
}

export function BarcodeScannerOverlay(props: BarcodeScannerOverlayProps) {
  const {
    open,
    onClose,
    onScan,
    onScanError,
    formats,
    scanInterval,
    torchButton: showTorch,
    wasmUrl,
    wasmFetcher,
    batchMode,
    continuousScan,
    autoSubmit,
    onSubmitForm,
    validationError,
  } = props;

  const [queueStore] = useState(() => createBarcodeQueueStore());
  const getSnapshot = () => getAllItems(queueStore);
  const subscribe = (onStoreChange: () => void) => queueStore.subscribe(onStoreChange);
  const queueItems = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const [phase, setPhase] = useState<'loading' | 'scanning' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, () => true);
  const camera = useBarcodeCamera({ videoRef });

  const getVideoElement = () => videoRef.current;

  const detect = useBarcodeDetect(getVideoElement, {
    enabled: open && camera.isActive,
    interval: scanInterval ?? 300,
    formats,
    // 2-13: batch mode must pass consecutive same-value detections through
    // (each physical scan produces processing); non-batch keeps the
    // single-value suppression window as anti-misfire.
    dedupe: !batchMode,
  });

  const { stop, start } = camera;

  const onCameraError = useEffectEvent((error: string) => {
    setPhase('error');
    setErrorMessage(error);
    onScanError?.(error);
  });

  useEffect(() => {
    if (camera.error && open) {
      onCameraError(camera.error);
    }
  }, [camera.error, open]);

  const onScanErrorRef = useRef(onScanError);
  useEffect(() => { onScanErrorRef.current = onScanError; });

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;

    if (!open) {
      stop();
      return;
    }

    const init = async () => {
      setPhase('loading');
      try {
        if (wasmUrl) {
          await prepareWasm(wasmUrl, signal, wasmFetcher);
        }
        if (signal.aborted) return;
        await start();
        if (signal.aborted) return;
        setPhase('scanning');
      } catch (err: any) {
        if (signal.aborted) return;
        setPhase('error');
        const msg = err?.message ?? t('flux.barcode.cameraUnavailable');
        setErrorMessage(msg);
        onScanErrorRef.current?.(msg);
      }
    };

    init();

    return () => {
      controller.abort();
      stop();
    };
  }, [open, wasmUrl, stop, start, wasmFetcher]);

  // Consume-once guard: `detect.result` stays non-null between detections and
  // the parent may re-render with a new onScan identity, which would otherwise
  // re-fire the same result (double dispatch in continuousScan/batchMode).
  // The guard keys on the result OBJECT identity: a re-render reuses the same
  // object (skipped), while a new detection is always a fresh object — in
  // batch mode consecutive same-value scans are distinct objects and each is
  // consumed (2-13), unlike the old `barcode|format` string key which dropped
  // them.
  const lastConsumedResultRef = useRef<BarcodeDetectResult | null>(null);
  useEffect(() => {
    if (!open) return;
    if (!detect.result) return;
    if (lastConsumedResultRef.current === detect.result) return;
    lastConsumedResultRef.current = detect.result;
    if (batchMode) {
      enqueueItem(queueStore, detect.result.barcode, detect.result.format, { alwaysAppend: batchMode });
      if (autoSubmit) {
        const pending = getPending(queueStore);
        for (const item of pending) {
          onScan({ barcode: item.rawValue, format: item.format });
          markSubmitted(queueStore, item.id);
        }
      }
    } else if (continuousScan) {
      onScan(detect.result);
    } else {
      onScan(detect.result);
      if (autoSubmit) {
        onSubmitForm?.();
      }
      onClose();
    }
  }, [open, detect.result, batchMode, continuousScan, autoSubmit, onScan, onClose, onSubmitForm, queueStore]);

  useEffect(() => {
    if (detect.error) {
      onScanError?.(detect.error);
    }
  }, [detect.error, onScanError]);

  const getStream = () => videoRef.current?.srcObject as MediaStream | null;

  const restartCamera = async () => {
    stop();
    await start();
  };

  const torch = useBarcodeTorch({ getStream, onRestartStream: restartCamera });

  function handleQueueSubmit() {
    const pending = getPending(queueStore);
    for (const item of pending) {
      onScan({ barcode: item.rawValue, format: item.format });
      markSubmitted(queueStore, item.id);
    }
  }

  function handleQueueDelete(id: string) {
    dequeueItem(queueStore, id);
  }

  function handleQueueClear() {
    clearQueue(queueStore);
  }

  const overlayRef = useRef<HTMLDivElement>(null);
  const portalContainer = usePortalContainer();

  useFocusTrap(overlayRef, open && portalContainer !== null, { scopeKey: portalContainer });

  // Escape closes the scanner dialog (keyboard parity with the close button).
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  if (portalContainer === null) return null;

  const scanAnnouncement = detect.result
    ? `${t('flux.barcode.scannedLabel')}: ${detect.result.barcode} (${detect.result.format})`
    : '';

  const overlayAriaLabel = t('flux.barcode.scannerDialogLabel');
  const liveRegionText = scanAnnouncement ||
    (phase === 'scanning' ? t('flux.barcode.scannerActive') :
     phase === 'error' ? `${t('flux.barcode.scannerError')}: ${errorMessage}` :
     t('flux.barcode.initializingScanner'));

  const overlay = (
    <div
      ref={overlayRef}
      data-slot="barcode-scanner-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={overlayAriaLabel}
      className={cn(
        'fixed inset-0 z-50 flex flex-col',
        'bg-black/80 backdrop-blur-sm',
        'animate-in fade-in duration-200',
      )}
    >
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {liveRegionText}
      </div>
      <div className="relative flex-1 flex items-center justify-center">
        {phase === 'loading' && (
          <div data-slot="barcode-scanner-loading" className="flex flex-col items-center gap-3 text-white">
            <Spinner className="size-8" />
            <span className="text-sm text-white/70">{t('flux.barcode.openingCamera')}</span>
          </div>
        )}

        {phase === 'error' && (
          <div data-slot="barcode-scanner-error" className="flex flex-col items-center gap-3 text-white/70">
            <ScanLine className="w-12 h-12 opacity-40" />
            <span className="text-sm">{errorMessage ?? t('flux.barcode.cameraUnavailable')}</span>
          </div>
        )}

        <video
          ref={videoRef}
          data-slot="barcode-scanner-video"
          className={cn('w-full h-full object-contain', phase !== 'scanning' && 'hidden')}
          playsInline
          muted
          aria-label={t('flux.barcode.cameraFeedLabel')}
        />

        <Button
          variant="ghost"
          size="icon"
          data-slot="barcode-scanner-close"
          className="absolute top-4 right-4 text-white/70 hover:text-white hover:bg-white/20 rounded-full"
          onClick={onClose}
          aria-label={t('flux.common.close')}
        >
          <X className="w-6 h-6" />
        </Button>

        {showTorch && torch.isAvailable && phase === 'scanning' && (
          <Button
            variant="ghost"
            size="icon"
            data-slot="barcode-scanner-torch"
            className="absolute top-4 left-4 text-white/70 hover:text-white hover:bg-white/20 rounded-full"
            onClick={torch.toggle}
            aria-label={torch.isOn ? t('flux.barcode.torchOffLabel') : t('flux.barcode.torchOnLabel')}
          >
            {torch.isOn ? <FlashlightOff className="w-5 h-5" /> : <Flashlight className="w-5 h-5" />}
          </Button>
        )}

        <div
          data-slot="barcode-scanner-status-text"
          className={cn(
            'absolute bottom-20 left-1/2 -translate-x-1/2 text-sm text-white/60',
            detect.isScanning ? 'opacity-100' : 'opacity-0',
          )}
        >
          {detect.isScanning ? statusMessages().recognizing : detect.error ? statusMessages().retry : ''}
        </div>
      </div>

      {!isOnline && (
        <div className="px-4 py-2 bg-yellow-600/90 text-white text-sm text-center">
          {t('flux.barcode.offlineQueueMessage')}
        </div>
      )}

      {validationError ? (
        <div
          data-slot="barcode-scanner-validation-error"
          role="alert"
          className="px-4 py-2 bg-destructive/90 text-white text-sm text-center"
        >
          {validationError}
        </div>
      ) : null}

      {batchMode && queueItems.length > 0 && (
        <div
          data-slot="barcode-queue-panel"
          className="bg-black/70 backdrop-blur border-t border-white/10 px-4 pt-3 pb-4 max-h-48 overflow-y-auto"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-white/60">{t('flux.barcode.itemsScanned', { count: queueItems.length })}</span>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                data-slot="barcode-queue-submit"
                className="text-xs text-white/80 hover:text-white"
                onClick={handleQueueSubmit}
                disabled={getPending(queueStore).length === 0}
              >
                {t('flux.barcode.batchConfirm')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-white/50 hover:text-white"
                onClick={handleQueueClear}
              >
                {t('flux.common.clear')}
              </Button>
            </div>
          </div>
          <div role="list">
          {queueItems.map((item) => (
            <div
              key={item.id}
              role="listitem"
              className="flex items-center justify-between py-1 px-2 rounded hover:bg-white/5 text-sm"
            >
              <span className="flex-1 text-white/80 truncate mr-2">{item.rawValue}</span>
              <span className="text-[10px] text-white/40 uppercase mr-2">{item.format}</span>
              {item.status === 'submitted' && <><Check className="w-3.5 h-3.5 text-green-400 shrink-0" aria-hidden="true" /><span className="sr-only">{t('flux.barcode.submittedLabel')}</span></>}
              {item.status === 'error' && <><XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" /><span className="sr-only">{t('flux.barcode.errorLabel')}</span></>}
              {item.status === 'duplicate' && <span className="text-[10px] text-yellow-400 shrink-0">{t('flux.barcode.duplicate')}</span>}
              {item.status === 'pending' && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="text-white/40 hover:text-white/80"
                  onClick={() => handleQueueDelete(item.id)}
                  aria-label={t('flux.barcode.deleteItemLabel')}
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              )}
            </div>
          ))}
        </div>
        </div>
      )}

      {props.children}
    </div>
  );

  return createPortal(overlay, portalContainer ?? document.body);
}
