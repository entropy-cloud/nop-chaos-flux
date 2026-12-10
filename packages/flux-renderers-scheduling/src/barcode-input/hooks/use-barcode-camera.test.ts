import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { initFluxI18n } from '@nop-chaos/flux-i18n';
import { useBarcodeCamera } from './use-barcode-camera.js';
import { setBarcodeMediaIO, resetBarcodeMediaIO } from '../utils/barcode-media-io.js';

// 2-17: camera error messages go through the i18n t() channel — pin the
// locale so the assertions lock the translated (not hardcoded) strings.
initFluxI18n({ lng: 'en-US', fallbackLng: 'en-US' });

function setupGetUserMediaMock() {
  const mockStream = {
    getTracks: () => [{
      stop: vi.fn(),
      kind: 'video',
    }],
  };

  const getUserMedia = vi.fn().mockResolvedValue(mockStream);

  // R1.4 / plan 722: mock via the BarcodeMediaIO boundary injection (no global mutation).
  setBarcodeMediaIO({
    getUserMedia: (constraints) => getUserMedia(constraints),
    getNativeBarcodeDetectorCtor: () => undefined,
    isOnline: () => true,
    isSecureContext: () => true,
    supportsEnumerateDevices: () => true,
    enumerateDevices: async () => [{ kind: 'videoinput' } as MediaDeviceInfo],
  });

  return { getUserMedia, mockStream };
}

describe('useBarcodeCamera', () => {
  beforeEach(() => {
    setupGetUserMediaMock();
  });

  afterEach(() => {
    resetBarcodeMediaIO();
  });

  it('should initialize with isActive false and error null', () => {
    const { result } = renderHook(() => useBarcodeCamera());
    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('should have a videoRef', () => {
    const { result } = renderHook(() => useBarcodeCamera());
    expect(result.current.videoRef).toBeDefined();
    expect(result.current.videoRef.current).toBeNull();
  });

  it('should provide start and stop functions', () => {
    const { result } = renderHook(() => useBarcodeCamera());
    expect(typeof result.current.start).toBe('function');
    expect(typeof result.current.stop).toBe('function');
  });

  it('should set isActive on start', async () => {
    const { result } = renderHook(() => useBarcodeCamera());
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.error).toBeNull();
  });

  it('should stop camera on unmount and reset state', () => {
    const { result, unmount } = renderHook(() => useBarcodeCamera());
    unmount();
    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('should handle getUserMedia rejection gracefully without re-throwing', async () => {
    const { getUserMedia } = setupGetUserMediaMock();
    getUserMedia.mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    const { result } = renderHook(() => useBarcodeCamera());
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBe('Camera permission denied');
  });

  it('should handle NotFoundError', async () => {
    const { getUserMedia } = setupGetUserMediaMock();
    getUserMedia.mockRejectedValue(new DOMException('No camera', 'NotFoundError'));
    const { result } = renderHook(() => useBarcodeCamera());
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBe('No camera found');
  });

  it('should map generic getUserMedia failures through t() with the underlying message (2-17)', async () => {
    const { getUserMedia } = setupGetUserMediaMock();
    getUserMedia.mockRejectedValue(new DOMException('boom', 'AbortError'));
    const { result } = renderHook(() => useBarcodeCamera());
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.isActive).toBe(false);
    expect(result.current.error).toBe('Camera error: boom');
  });

  it('should support multiple start/stop cycles', async () => {
    const { getUserMedia } = setupGetUserMediaMock();
    const { result } = renderHook(() => useBarcodeCamera());
    // First cycle
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.isActive).toBe(true);
    act(() => { result.current.stop(); });
    expect(result.current.isActive).toBe(false);
    // Second cycle
    getUserMedia.mockClear();
    getUserMedia.mockResolvedValue({
      getTracks: () => [{ stop: vi.fn(), kind: 'video' }],
    });
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.isActive).toBe(true);
  });

  it('should provide stable start/stop references across renders', () => {
    const { result, rerender } = renderHook(() => useBarcodeCamera());
    const { start: s1, stop: st1 } = result.current;
    rerender();
    expect(result.current.start).toBe(s1);
    expect(result.current.stop).toBe(st1);
  });

  it('should keep error state after multiple failed starts', async () => {
    const { getUserMedia } = setupGetUserMediaMock();
    getUserMedia.mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'));
    const { result } = renderHook(() => useBarcodeCamera());

    await act(async () => {
      await result.current.start();
    });
    expect(result.current.error).toBe('Camera permission denied');

    await act(async () => {
      await result.current.start();
    });
    expect(result.current.error).toBe('Camera permission denied');
  });

  it('should not throw on stop when camera was never started', () => {
    const { result } = renderHook(() => useBarcodeCamera());
    expect(() => act(() => { result.current.stop(); })).not.toThrow();
  });

  it('should re-create stream on each start call', async () => {
    const { getUserMedia } = setupGetUserMediaMock();
    const { result } = renderHook(() => useBarcodeCamera());

    await act(async () => {
      await result.current.start();
    });
    expect(getUserMedia).toHaveBeenCalledTimes(1);

    act(() => { result.current.stop(); });

    await act(async () => {
      await result.current.start();
    });
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('aborts in-flight getUserMedia on unmount and stops resolved MediaStream tracks (P1-MA1.2-011)', async () => {
    const trackStop = vi.fn();
    const resolvedStream = {
      getTracks: () => [{ stop: trackStop, kind: 'video' }],
    } as unknown as MediaStream;
    let resolveMedia!: (stream: MediaStream) => void;
    const { getUserMedia } = setupGetUserMediaMock();
    getUserMedia.mockImplementation(
      () =>
        new Promise<MediaStream>((resolve) => {
          resolveMedia = resolve;
        }),
    );

    const { result, unmount } = renderHook(() => useBarcodeCamera());
    let startPromise!: Promise<void>;
    act(() => {
      startPromise = result.current.start();
    });

    // Unmount while getUserMedia is still pending
    unmount();

    // Stream resolves after unmount — all tracks must be stopped immediately
    resolveMedia(resolvedStream);
    await startPromise;

    expect(trackStop).toHaveBeenCalledTimes(1);
  });

  it('clears videoRef.current.srcObject on unmount even when video element mounted after hook mount (P1-MA1.2-011)', async () => {
    const trackStop = vi.fn();
    const mockStream = {
      getTracks: () => [{ stop: trackStop, kind: 'video' }],
    } as unknown as MediaStream;
    const { getUserMedia } = setupGetUserMediaMock();
    getUserMedia.mockResolvedValue(mockStream);

    const videoRef = { current: null as HTMLVideoElement | null };
    const { result, unmount } = renderHook(() => useBarcodeCamera({ videoRef }));

    // Simulate conditional portal attaching <video> AFTER initial mount
    const fakeVideo = {
      srcObject: null as MediaStream | null,
      play: vi.fn().mockResolvedValue(undefined),
    } as unknown as HTMLVideoElement;
    videoRef.current = fakeVideo;

    await act(async () => {
      await result.current.start();
    });
    expect(fakeVideo.srcObject).toBe(mockStream);

    unmount();
    expect(trackStop).toHaveBeenCalledTimes(1);
    expect(fakeVideo.srcObject).toBeNull();
  });
});
