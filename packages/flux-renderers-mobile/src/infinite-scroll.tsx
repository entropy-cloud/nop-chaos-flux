import React from 'react';
import type { RendererComponentProps } from '@nop-chaos/flux-core';
import { t } from '@nop-chaos/flux-i18n';
import { Button, Spinner, cn } from '@nop-chaos/ui';
import type { InfiniteScrollSchema } from './schemas.js';

type InfiniteScrollStatus = 'normal' | 'loading' | 'finished' | 'error';

// MM-12: onLoadMore emits a structured payload like the package's other 5
// semantic events. `source` discriminates the three trigger paths so action
// authors can distinguish auto-paginate from a user-initiated retry.
type LoadMoreSource = 'intersection' | 'immediate' | 'retry';

export interface LoadMoreEvent {
  type: 'loadmore';
  source: LoadMoreSource;
}

function resolveStatus(runtime: {
  hasMore?: boolean;
  loading?: boolean;
  error?: boolean | string;
}): InfiniteScrollStatus {
  if (runtime.error === true || typeof runtime.error === 'string') return 'error';
  if (runtime.hasMore === false) return 'finished';
  if (runtime.loading === true) return 'loading';
  return 'normal';
}

// MM-20: the dominant mobile list pattern nests a list inside an inner
// scrollable <div> (page header + scrollable list + footer). Previously the
// observer never passed `root`, so it always observed viewport intersection —
// a nested list whose own scroller bottomed out never fired onLoadMore. Walk
// up from the sentinel to the first ancestor with `overflow-y: auto/scroll`
// and use it as the IO root; fall back to the viewport (current behavior) when
// none is found. Detection happens at observe time only (no new schema field).
function findScrollableAncestor(node: HTMLElement | null): HTMLElement | null {
  let current = node?.parentElement ?? null;
  while (current) {
    const overflowY = getComputedStyle(current).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

// plan 839 N2: the immediate-check path must honor the same viewport proximity
// contract as the intersection path (schemas.ts: "内容不足一屏时自动加载") —
// without it, the loading true→false release cycle re-fired the effect once per
// finished page and drained the whole dataset regardless of scroll position.
function isSentinelNearViewport(node: HTMLElement, distance: number): boolean {
  const root = findScrollableAncestor(node);
  const rootTop = root ? root.getBoundingClientRect().top : 0;
  const rootBottom = root ? root.getBoundingClientRect().bottom : window.innerHeight;
  const rect = node.getBoundingClientRect();
  return rect.top < rootBottom + distance && rect.bottom > rootTop - distance;
}

export function InfiniteScrollRenderer(props: RendererComponentProps<InfiniteScrollSchema>) {
  const slotProps = props.props;
  const disabled = slotProps.disabled === true;
  const distance = typeof slotProps.distance === 'number' ? slotProps.distance : 200;
  const immediateCheck = slotProps.immediateCheck !== false;

  const hasMore = slotProps.hasMore;
  const loading = slotProps.loading;
  const error = slotProps.error;

  const loadingText =
    slotProps.loadingText ?? t('flux.mobile.infiniteScroll.loading', { defaultValue: '加载中...' });
  const finishedText =
    slotProps.finishedText ?? t('flux.mobile.infiniteScroll.finished', { defaultValue: '没有更多了' });
  const errorText =
    slotProps.errorText ?? t('flux.mobile.infiniteScroll.error', { defaultValue: '加载失败，点击重试' });

  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const onLoadMoreRef = React.useRef(props.events.onLoadMore);
  React.useEffect(() => {
    onLoadMoreRef.current = props.events.onLoadMore;
  }, [props.events.onLoadMore]);
  // NEW-C7-01: the dispatch scope is read via a ref so fireLoadMore keeps a
  // stable identity (React Compiler memoization preservation).
  const nodeScopeRef = React.useRef(props.node.scope);
  React.useEffect(() => {
    nodeScopeRef.current = props.node.scope;
  }, [props.node.scope]);

  // Semantic resolution (kept as explicit booleans so implicit-truthy values
  // do not accidentally engage the guards): `hasMore === false` means the host
  // explicitly declared "no more data"; any other value (true/undefined) keeps
  // loading eligible. `error === true | string` fully suspends auto-loading.
  const isFinished = hasMore === false;
  const hasError = error === true || typeof error === 'string';

  // MA-13: local in-flight guard. The host `loading` prop only flips AFTER the
  // host receives the onLoadMore event, so the IntersectionObserver callback
  // and the immediateCheck effect can both fire before `loading` turns true.
  // This ref synchronously dedupes those auto paths. It is released on any
  // `loading` OR `error` transition (OA-16): the host clearing `error` without
  // touching `loading` is a documented recovery lever (see Failure Paths
  // `is-errorclear-retry`), so the guard must release on that path too.
  // If neither prop ever updates, the guard stays — over-locking is the
  // conservative, safe failure mode (better than duplicate requests).
  const isLoadingRef = React.useRef(false);
  // MM-16: only release the in-flight guard when `loading`/`error` actually
  // change — not on every effect invocation. Under React 19 StrictMode the
  // effect re-runs on the second mount setup (setup → cleanup → setup);
  // unconditionally clearing isLoadingRef.current there wiped the guard before
  // the immediateCheck effect re-ran, producing a duplicate onLoadMore
  // dispatch. Tracking the previous values keeps the guard set across the
  // StrictMode re-setup while preserving OA-16 (host clearing `error` still
  // releases the guard) and MA-13 (observer-vs-immediateCheck dedupe within a
  // single mount).
  const prevLoadingErrorRef = React.useRef<{ loading?: boolean; error?: boolean | string }>({});
  React.useEffect(() => {
    const prev = prevLoadingErrorRef.current;
    // e2e23-p3 (mes-andon 20-vs-10): releasing the guard on EVERY loading
    // transition also released it on the false→true ACK — the host setting
    // `loading: true` mid-flight wiped the guard while the request was still
    // outstanding, and the observer recreated by the `loading` dep change
    // fired its initial callback again, double-dispatching onLoadMore
    // (sequential page 1+2 both consumed at mount). Release only on the
    // completion edge (true→false) or an error-clear transition (OA-16);
    // the false→true ACK must keep the guard set.
    if (prev.error !== error) {
      isLoadingRef.current = false;
    } else if (prev.loading === true && loading === false) {
      isLoadingRef.current = false;
    }
    prevLoadingErrorRef.current = { loading, error };
  }, [loading, error]);

  // MA-14: every onLoadMore dispatch is guarded against reject / sync-throw so
  // a failing action never crashes the renderer; the host surfaces failure via
  // the `error` prop (retry <Button>). The call itself stays synchronous to
  // preserve the original timing contract. NEW-MM-01: a DEV-only diagnostic is
  // emitted on rejection/throw so debugging a misconfigured action does not
  // require guessing why nothing happens; runtime control flow is unchanged
  // and non-DEV builds stay silent.
  const fireLoadMore = React.useCallback((source: LoadMoreSource) => {
    isLoadingRef.current = true;
    // NEW-C7-01: dispatch carries the event/evaluationBindings ctx so action
    // args templates can read ${source} from the payload (bug 83 family
    // convention). The scope comes from the renderer node.
    const payload = { type: 'loadmore', source };
    try {
      void Promise.resolve(
        onLoadMoreRef.current?.(payload, {
          event: payload,
          evaluationBindings: payload,
          scope: nodeScopeRef.current,
        }),
      ).catch((err: unknown) => {
        if (import.meta.env?.DEV) {
          console.error('[flux.infinite-scroll] onLoadMore rejected.', err);
        }
      });
    } catch (err: unknown) {
      if (import.meta.env?.DEV) {
        console.error('[flux.infinite-scroll] onLoadMore threw synchronously.', err);
      }
    }
  }, []);

  const status = resolveStatus({ hasMore, loading, error });

  React.useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const node = sentinelRef.current;
    if (!node) return;

    // MM-20: root the observer at the nearest scrollable ancestor when one
    // exists, so a list nested inside an inner scroller fires onLoadMore when
    // THAT scroller (not the viewport) reaches the bottom. Omit `root` to keep
    // the viewport-observing behavior when no scrollable ancestor is found.
    const scrollableAncestor = findScrollableAncestor(node);
    const observerOptions: IntersectionObserverInit = {
      rootMargin: `0px 0px ${distance}px 0px`,
    };
    if (scrollableAncestor) {
      observerOptions.root = scrollableAncestor;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (disabled) return;
        if (isFinished) return;
        if (loading === true) return;
        // OA-10: an error state fully suspends automatic loading — only the
        // explicit retry <Button> (triggerLoadMore) may resume, so the user
        // is always routed through the retry UX instead of silent re-fetches.
        if (hasError) return;
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (isLoadingRef.current) continue;
            fireLoadMore('intersection');
          }
        }
      },
      observerOptions,
    );

    observer.observe(node);
    return () => observer.disconnect();
    // `error` (via hasError) is included so the observer is rebuilt armed with
    // the correct guard when entering/leaving the error state (OA-10, MA-20).
  }, [distance, disabled, isFinished, loading, hasError, fireLoadMore]);

  React.useEffect(() => {
    if (!immediateCheck) return;
    if (disabled) return;
    if (isFinished) return;
    if (loading === true) return;
    if (hasError) return;
    if (isLoadingRef.current) return;
    const node = sentinelRef.current;
    if (node && !isSentinelNearViewport(node, distance)) return;
    fireLoadMore('immediate');
  }, [immediateCheck, disabled, isFinished, loading, hasError, fireLoadMore, distance]);

  const triggerLoadMore = () => {
    if (disabled) return;
    if (isFinished) return;
    if (isLoadingRef.current) return;
    fireLoadMore('retry');
  };

  // OA-17 (Decision a): a host-supplied error string overrides the default
  // `errorText`, so the documented `error?: boolean | string` union actually
  // carries the host's semantic message. Boolean `true` (or no string) falls
  // back to `errorText`.
  const displayedErrorText =
    typeof error === 'string' && error.length > 0 ? error : errorText;

  const bodyContent = props.regions.body?.render() as React.ReactNode;

  return (
    <div
      className={cn('nop-infinite-scroll', props.meta.className)}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
      data-slot="infinite-scroll"
      data-status={status}
    >
      <div data-slot="infinite-scroll-body">
        {bodyContent}
      </div>
      <div
        data-slot="infinite-scroll-sentinel"
        ref={sentinelRef}
        aria-hidden="true"
        style={{ height: 1 }}
      />
      <div
        data-slot="infinite-scroll-status"
        role="status"
        aria-live="polite"
        data-status-text={
          status === 'loading'
            ? loadingText
            : status === 'finished'
              ? finishedText
              : status === 'error'
                ? displayedErrorText
                : undefined
        }
      >
        {status === 'loading' ? (
          <span>
            <Spinner className="size-4" />
            <span className="ml-2">{loadingText}</span>
          </span>
        ) : null}
        {status === 'finished' ? <span>{finishedText}</span> : null}
        {status === 'error' ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-center"
            disabled={disabled}
            onClick={(event) => {
              event.stopPropagation();
              triggerLoadMore();
            }}
          >
            {displayedErrorText}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
