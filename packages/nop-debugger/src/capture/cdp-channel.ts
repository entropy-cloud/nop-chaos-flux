export interface CdpScreenshot {
  base64: string;
  mime: string;
}

/**
 * Host-registered CDP screenshot hook (capture design §2.1 channel A). The host
 * owns the `Page.captureScreenshot` wiring; the kernel never touches CDP
 * protocol details.
 */
export interface CdpChannelHook {
  (opts: { cid?: string; tag: string }): Promise<CdpScreenshot>;
}

export interface CdpChannelRegistry {
  register(hook: CdpChannelHook): () => void;
  active(): CdpChannelHook | null;
}

export function createCdpChannelRegistry(): CdpChannelRegistry {
  let hook: CdpChannelHook | null = null;
  return {
    register(candidate) {
      if (hook) {
        throw new Error('[nop-debugger] CDP screenshot channel already registered');
      }
      hook = candidate;
      return () => {
        if (hook === candidate) {
          hook = null;
        }
      };
    },
    active() {
      return hook;
    },
  };
}

export const CDP_FRAME_TAG = 'diag:cdp';

export interface CdpFrameCapture {
  tag: 'diag:cdp';
  keyframe: string;
  base64: string;
  mime: string;
}

interface CdpSupplementResult {
  frames: CdpFrameCapture[];
  degraded: string[];
}

/** High-fidelity supplement capture over the host hook; per-frame failure/timeout degrades to a skip. */
export async function captureCdpKeyframeSupplements(args: {
  keyframeTags: string[];
  hook: CdpChannelHook;
  cid?: string;
  timeoutMs?: number;
}): Promise<CdpSupplementResult> {
  const timeoutMs = args.timeoutMs ?? 2000;
  const frames: CdpFrameCapture[] = [];
  const degraded: string[] = [];
  for (const keyframe of args.keyframeTags) {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const shot = await Promise.race([
        args.hook({ cid: args.cid, tag: CDP_FRAME_TAG }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`cdp capture timed out after ${timeoutMs}ms`)), timeoutMs);
        }),
      ]);
      frames.push({ tag: CDP_FRAME_TAG, keyframe, base64: shot.base64, mime: shot.mime });
    } catch (error) {
      degraded.push(`cdp keyframe ${keyframe}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return { frames, degraded };
}
