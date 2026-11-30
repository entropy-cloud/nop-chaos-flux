import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ActionSchema, ComponentHandle, RendererComponentProps } from '@nop-chaos/flux-core';
import { createLazyLibLoader } from '@nop-chaos/flux-core';
import {
  createNormalizedActionEvent,
  hasRendererSlotContent,
  resolveRendererSlotContent,
  useCurrentComponentRegistry,
  useRenderScope,
} from '@nop-chaos/flux-react';
import { t } from '@nop-chaos/flux-i18n';
import { cn, Spinner } from '@nop-chaos/ui';
import type { EChartsSchema } from './echarts-schemas.js';
import type { EChartsType } from './echarts-setup.js';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 裁决 A3：flux on* 命名 → ECharts 原生事件名，不发明平行命名。 */
const NATIVE_EVENT_BINDINGS: Array<{ fluxKey: string; native: string }> = [
  { fluxKey: 'onClick', native: 'click' },
  { fluxKey: 'onDblClick', native: 'dblclick' },
  { fluxKey: 'onMouseOver', native: 'mouseover' },
  { fluxKey: 'onMouseOut', native: 'mouseout' },
  { fluxKey: 'onMouseDown', native: 'mousedown' },
  { fluxKey: 'onMouseUp', native: 'mouseup' },
  { fluxKey: 'onContextMenu', native: 'contextmenu' },
  { fluxKey: 'onDataZoom', native: 'dataZoom' },
  { fluxKey: 'onLegendSelectChanged', native: 'legendselectchanged' },
];

const KNOWN_FLUX_EVENT_KEYS = new Set(NATIVE_EVENT_BINDINGS.map((binding) => binding.fluxKey));

function isValidDatasetSource(value: unknown): boolean {
  if (Array.isArray(value)) {
    return true;
  }
  if (isPlainObject(value)) {
    const columns = Object.values(value);
    return columns.length > 0 && columns.every((entry) => Array.isArray(entry));
  }
  return false;
}

// 测试/程序化断言锚点：以 schema componentId 为键（pivot `__flux_pivot_<id>` /
// map `__flux_map_<id>` 先例同款——echarts API 级 e2e（convertToPixel 求命中点）
// 需要页面上下文可达的实例句柄）。
function exposeEChartsInstance(key: string, chart: unknown): void {
  if (typeof window === 'undefined' || key.length === 0) {
    return;
  }
  (window as unknown as Record<string, unknown>)[`__flux_echarts_${key}`] = { chart };
}

function clearExposedEChartsInstance(key: string): void {
  if (typeof window === 'undefined' || key.length === 0) {
    return;
  }
  delete (window as unknown as Record<string, unknown>)[`__flux_echarts_${key}`];
}

interface ResolvedDatasetBinding {
  source: unknown;
  raw: Record<string, unknown>;
}

interface ResolvedMapBinding {
  name: string;
  geoJson: Record<string, unknown>;
}

type EChartsSetupModule = typeof import('./echarts-setup.js');

// 统一延迟加载机制（flux-core createLazyLibLoader）：echarts 全量模块的 promise 记忆化
// 不再本文件手写（失败清除缓存 → 下次挂载重试，语义与原实现一致）。
const loadEChartsSetup = createLazyLibLoader(
  (): Promise<EChartsSetupModule> => import('./echarts-setup.js'),
);

export function EChartsRenderer(props: RendererComponentProps<EChartsSchema>) {
  const componentRegistry = useCurrentComponentRegistry();
  const scope = useRenderScope();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const lastOptionRef = useRef<Record<string, unknown> | null>(null);
  const [chartInstance, setChartInstance] = useState<EChartsType | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  // events 经编译 props 通道（M3 plan 2026-11-27-mmr-m3 Phase 3）：definition 的
  // `compile` 钩子在编译期 verbatim 捕获整张 event map（captureVerbatimValue），
  // args 模板原样保留、dispatch 期结合 normalized event 求值——不经编译期深求值，
  // 运行时不再读 raw schema。
  const eventsMap = isPlainObject(props.props.events)
    ? (props.props.events as Record<string, unknown>)
    : undefined;

  const option = props.props.option;
  const optionIsObject = isPlainObject(option);
  const series = optionIsObject ? option.series : undefined;
  const hasSeries = Array.isArray(series) && series.length > 0;
  // plan 2026-09-28-5 Phase 2: loading 优先于空态（对齐 chart-renderer 范式）——
  // 首次异步加载（option/dataset 尚空）显示 loading 而非"暂无数据"。
  const loading = props.props.loading === true;
  const datasetBinding = props.props.dataset;
  const mapBinding = props.props.map;
  const emptyContent = resolveRendererSlotContent(props, 'empty', {
    fallback: t('flux.common.noData'),
  });
  const hasEmptySlotContent = hasRendererSlotContent(emptyContent);

  const datasetInfo = useMemo((): ResolvedDatasetBinding | null => {
    if (!isPlainObject(datasetBinding)) {
      return null;
    }
    const raw = datasetBinding;
    let source: unknown = raw.source;
    if (typeof source === 'string') {
      try {
        source = props.helpers.evaluate(source);
      } catch (error) {
        console.warn('[flux-echarts] dataset.source expression evaluation failed:', error);
        return null;
      }
    }
    if (!isValidDatasetSource(source)) {
      if (source !== undefined) {
        console.warn(
          '[flux-echarts] dataset.source must resolve to a row array, a columnar object, or a 2D array; ignoring the dataset binding.',
        );
      }
      return null;
    }
    return { source, raw };
  }, [datasetBinding, props.helpers]);

  const datasetEmpty =
    datasetInfo !== null && Array.isArray(datasetInfo.source) && datasetInfo.source.length === 0;

  const mapInfo = useMemo((): ResolvedMapBinding | null => {
    if (!isPlainObject(mapBinding)) {
      return null;
    }
    const raw = mapBinding;
    let geoJson: unknown = raw.geoJson;
    if (typeof geoJson === 'string') {
      try {
        geoJson = props.helpers.evaluate(geoJson);
      } catch (error) {
        console.warn('[flux-echarts] map.geoJson expression evaluation failed:', error);
        return null;
      }
    }
    if (typeof raw.name !== 'string' || !isPlainObject(geoJson)) {
      console.warn(
        '[flux-echarts] map binding requires a string name and a resolved geoJson object; ignoring the map binding.',
      );
      return null;
    }
    return { name: raw.name, geoJson };
  }, [mapBinding, props.helpers]);

  const mapUnavailable = isPlainObject(mapBinding) && mapInfo === null;

  const composedOption = useMemo((): unknown => {
    if (!optionIsObject || !datasetInfo) {
      return option;
    }
    const nextDataset: Record<string, unknown> = { source: datasetInfo.source };
    if (datasetInfo.raw.dimensions !== undefined) {
      nextDataset.dimensions = datasetInfo.raw.dimensions;
    }
    if (datasetInfo.raw.transform !== undefined) {
      nextDataset.transform = datasetInfo.raw.transform;
    }
    return { ...option, dataset: nextDataset };
  }, [option, optionIsObject, datasetInfo]);

  useEffect(() => {
    if (!datasetInfo || !optionIsObject) {
      return;
    }
    const dimensions = datasetInfo.raw.dimensions;
    const source = datasetInfo.source;
    if (
      Array.isArray(dimensions) &&
      Array.isArray(source) &&
      source.length > 0 &&
      isPlainObject(source[0])
    ) {
      const keys = Object.keys(source[0]);
      for (const dim of dimensions) {
        if (typeof dim === 'string' && !keys.includes(dim)) {
          console.warn(`[flux-echarts] dimension "${dim}" not found in dataset source keys.`);
        }
      }
    }
    if (Array.isArray(dimensions) && optionIsObject && Array.isArray(option.series)) {
      for (const entry of option.series) {
        if (!isPlainObject(entry) || !isPlainObject(entry.encode)) {
          continue;
        }
        for (const [channel, ref] of Object.entries(entry.encode)) {
          const refs = Array.isArray(ref) ? ref : [ref];
          for (const item of refs) {
            if (typeof item === 'string' && !dimensions.includes(item)) {
              console.warn(
                `[flux-echarts] encode.${channel} references unknown dimension: ${item}`,
              );
            }
          }
        }
      }
    }
  }, [datasetInfo, optionIsObject, option]);
  const rendererMode = props.props.renderer === 'svg' ? 'svg' : 'canvas';
  const theme = props.props.theme;
  const initOptions = isPlainObject(props.props.initOptions) ? props.props.initOptions : undefined;
  const notMerge = props.props.notMerge === true;
  const lazyUpdate = props.props.lazyUpdate === true;
  const componentId =
    typeof props.props.componentId === 'string' ? props.props.componentId : props.id;
  const height = props.props.height;
  const chartHeight = typeof height === 'number' ? `${height}px` : height ? height : '400px';

  useEffect(() => {
    if (!optionIsObject || mapUnavailable) {
      return;
    }
    let cancelled = false;
    let instance: EChartsType | null = null;

    loadEChartsSetup()
      .then(({ getECharts }) => {
        if (cancelled) {
          return;
        }
        // P1-MA1.2-001: 成功即复位——失败位只有这一条复位路径；配合 canvas div
        // 常驻挂载（overlay 化），复位后的重试 attempt 总能拿到 container。
        setLoadFailed(false);
        // init 门禁保持原语义：loading/空数据时不初始化（仅预载 chunk）。
        if (loading || datasetEmpty) {
          return;
        }
        const container = containerRef.current;
        if (!container) {
          return;
        }
        const { init, registerMap } = getECharts();
        if (mapInfo) {
          registerMap(mapInfo.name, mapInfo.geoJson as never);
        }
        const themeArg = typeof theme === 'string' || isPlainObject(theme) ? theme : 'flux';
        instance = init(container, themeArg as string, {
          renderer: rendererMode,
          ...initOptions,
        });
        chartRef.current = instance;
        lastOptionRef.current = null;
        exposeEChartsInstance(componentId, instance);
        setChartInstance(instance);
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        console.warn('[flux-echarts] failed to load the echarts chunk:', error);
        setLoadFailed(true);
      });

    return () => {
      cancelled = true;
      clearExposedEChartsInstance(componentId);
      instance?.dispose();
      chartRef.current = null;
      setChartInstance(null);
    };
    // componentId joins the deps: the observation anchor is keyed by it, so an
    // id change re-inits (and re-exposes) — same lifecycle as the instance.
    // `loading` joins the deps: the canvas container only mounts after loading
    // resolves, so an init attempt made while loading=true (container null)
    // must be retried once the spinner branch swaps to the canvas branch.
  }, [
    optionIsObject,
    mapUnavailable,
    mapInfo,
    datasetEmpty,
    rendererMode,
    theme,
    initOptions,
    componentId,
    loading,
    loadFailed,
  ]);

  useEffect(() => {
    const instance = chartRef.current;
    if (!instance || !optionIsObject) {
      return;
    }
    if (lastOptionRef.current === composedOption) {
      return;
    }
    lastOptionRef.current = composedOption as Record<string, unknown>;
    instance.setOption(composedOption as Record<string, unknown>, { notMerge, lazyUpdate });
  }, [chartInstance, composedOption, optionIsObject, notMerge, lazyUpdate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !chartInstance || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => {
      chartRef.current?.resize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [chartInstance]);

  useEffect(() => {
    if (!chartInstance || !eventsMap) {
      return;
    }
    const events = eventsMap;
    for (const key of Object.keys(events)) {
      if (!KNOWN_FLUX_EVENT_KEYS.has(key)) {
        console.warn(
          `[flux-echarts] unknown echarts event key "${key}"; expected one of ${[...KNOWN_FLUX_EVENT_KEYS].join(', ')}.`,
        );
      }
    }
    const nativeBindings: Array<[string, unknown]> = [
      ['click', events?.onClick],
      ['dblclick', events?.onDblClick],
      ['mouseover', events?.onMouseOver],
      ['mouseout', events?.onMouseOut],
      ['mousedown', events?.onMouseDown],
      ['mouseup', events?.onMouseUp],
      ['contextmenu', events?.onContextMenu],
      ['dataZoom', events?.onDataZoom],
      ['legendselectchanged', events?.onLegendSelectChanged],
    ];
    const handlers: Array<[string, (params: unknown) => void]> = [];
    for (const [native, action] of nativeBindings) {
      if (action === undefined) {
        continue;
      }
      const handler = (params: unknown) => {
        // CX-10 action-eval contract (map-renderer 同款裁决): expose the event
        // payload under the bindings root so schema args like '${event.name}'
        // evaluate — the normalized ctx.event alone never reaches the args
        // evaluation scope, and the action would fail silently.
        const payload = isPlainObject(params) ? params : { params };
        const normalized = createNormalizedActionEvent({ type: native, ...payload });
        try {
          void Promise.resolve(
            props.helpers.dispatch(action as ActionSchema, {
              event: normalized,
              evaluationBindings: { ...payload, event: normalized },
              scope,
            }),
          ).catch((error: unknown) => {
            console.warn('[flux-echarts] event action dispatch failed:', error);
          });
        } catch (error) {
          console.warn('[flux-echarts] event action dispatch failed:', error);
        }
      };
      chartInstance.on(native, handler);
      handlers.push([native, handler]);
    }
    return () => {
      for (const [native, handler] of handlers) {
        chartInstance.off(native, handler);
      }
    };
  }, [chartInstance, eventsMap, scope, props.helpers]);

  const chartHandle: ComponentHandle = useMemo(
    () => ({
      id: componentId,
      type: 'echarts',
      get ref() {
        return containerRef.current;
      },
      capabilities: {
        invoke(method, _payload) {
          if (method === 'resize') {
            chartRef.current?.resize();
            return { ok: true };
          }
          return { ok: false, error: new Error(`Unsupported echarts handle method: ${method}`) };
        },
        hasMethod(method) {
          return method === 'resize';
        },
        listMethods() {
          return ['resize'];
        },
      },
    }),
    [componentId],
  );

  useEffect(() => {
    if (!componentRegistry) return;
    return componentRegistry.register(chartHandle, { cid: props.meta.cid });
  }, [chartHandle, componentRegistry, props.meta.cid]);

  const isEmpty = !optionIsObject || datasetEmpty || mapUnavailable;

  return (
    <div
      className={cn('nop-echarts', props.meta.className)}
      style={{ height: chartHeight } as CSSProperties}
      data-testid={props.meta.testid || undefined}
      data-cid={props.meta.cid || undefined}
      data-empty={isEmpty || !hasSeries ? 'true' : undefined}
    >
      {/* P1-MA1.2-001: canvas div 常驻挂载（overlay 化）——chunk 失败后不再卸载
          容器，重试 attempt 的 containerRef 始终可达；error 优先于 loading/empty，
          「暂无数据」不再掩盖真实故障。 */}
      <div
        data-slot="echarts-canvas"
        ref={containerRef}
        style={{ width: '100%', height: '100%' }}
        role="img"
        aria-label={t('flux.common.chart')}
        hidden={loadFailed || loading || isEmpty ? true : undefined}
      />
      {loadFailed ? (
        <div data-slot="echarts-error">{t('flux.common.loadFailed')}</div>
      ) : loading ? (
        <div data-slot="echarts-loading" role="status" aria-live="polite">
          <Spinner className="size-4" aria-hidden="true" />
          <span>{t('flux.common.loading')}</span>
        </div>
      ) : isEmpty ? (
        <div data-slot="echarts-empty">
          {hasEmptySlotContent ? emptyContent : t('flux.common.noData')}
        </div>
      ) : null}
    </div>
  );
}
