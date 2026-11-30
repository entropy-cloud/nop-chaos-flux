import React, { useEffect, useState } from 'react';
import { Badge, Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs, TabsContent, TabsList, TabsTrigger } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import { collectTags, DEFAULT_FILTER_STATE, filterSpecs, parseFilterState, serializeFilterState, type FilterState, type SortOrder } from './filters.js';
import { STATUS_ORDER, countByStatus, type ViewerReport } from './types.js';
import { MoonIcon, SearchIcon, SunIcon } from './icons.js';
import { STATUS_BADGE_VARIANT, SpecDetail, statusLabel } from './spec-panels.js';
import { HistoryPanel } from './history-panel.js';
import { EmptyState } from './empty-state.js';

// WT7 theme mechanism: `[data-mode='dark']` on :root is primary (playground
// precedent; tokens.css also accepts `.dark` as dual-form). Light is the
// deterministic prerender default; the first interactive effect applies the
// stored override or the system preference.
const VIEWER_MODE_KEY = 'flux-viewer-mode';
type ViewerMode = 'light' | 'dark';

function SkeletonBlock({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded bg-muted', className)} />;
}

/** Loading/missing-data skeleton (WT7): replaces the bare text fallback that
 * previously ran when window.__FLUX_REPORT__ is absent at hydrate time. */
export function ViewerLoading({ note }: { note?: string }) {
  return (
    <div className="mx-auto max-w-6xl space-y-3 p-4" data-testid="viewer-loading">
      <SkeletonBlock className="h-6 w-56" />
      <SkeletonBlock className="h-4 w-80" />
      <div className="space-y-2 rounded border p-3">
        <SkeletonBlock className="h-4 w-full" />
        <SkeletonBlock className="h-4 w-11/12" />
        <SkeletonBlock className="h-4 w-4/5" />
      </div>
      {note ? <p className="text-xs text-muted-foreground" data-testid="viewer-loading-note">{note}</p> : null}
    </div>
  );
}

function formatDuration(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

export function ReportViewerApp({ report }: { report: ViewerReport }) {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTER_STATE);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewerMode>('light');
  // External synchronization (DOM attribute + localStorage) happens at event
  // time, not in an effect: the light default keeps prerender deterministic and
  // the single mount effect below applies the stored override / system
  // preference once interactive.
  const applyMode = (next: ViewerMode): void => {
    setMode(next);
    document.documentElement.dataset.mode = next;
    if (next === 'dark') window.localStorage.setItem(VIEWER_MODE_KEY, 'dark');
    else window.localStorage.removeItem(VIEWER_MODE_KEY);
  };
  // URL-hash persistence applies after mount only — the prerendered markup uses
  // default state so hydration never mismatches; hash wins once interactive.
  // Deferred a frame like the ui carousel precedent: synchronous setState in an
  // effect body triggers a cascading render (react-hooks/set-state-in-effect).
  useEffect(() => {
    const defer = (fn: () => void): void => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fn);
      else setTimeout(fn, 0);
    };
    defer(() => {
      setFilters(parseFilterState(window.location.hash));
      const stored = window.localStorage.getItem(VIEWER_MODE_KEY);
      const preferred: ViewerMode = stored === 'dark' || stored === 'light' ? stored : window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      applyMode(preferred);
    });
  }, []);
  useEffect(() => {
    const serialized = serializeFilterState(filters);
    const next = serialized ? `#${serialized}` : '';
    if (window.location.hash !== next) window.history.replaceState(null, '', next || window.location.pathname);
  }, [filters]);

  // WT7 keyboard navigation: `/` focuses the search input, Escape drills back
  // from spec detail to the list (timeline ←/→ stepping lives in trace-viewer).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const typing = target !== null && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (event.key === '/' && !typing) {
        event.preventDefault();
        (document.querySelector('[data-testid="search-input"]') as HTMLInputElement | null)?.focus();
      } else if (event.key === 'Escape' && !typing) {
        setSelected((prev) => (prev !== null ? null : prev));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const counts = countByStatus(report.specs);
  const visible = filterSpecs(report.specs, filters);
  const maxDuration = Math.max(1, ...visible.map((spec) => spec.durationMs));
  const tags = collectTags(report.specs);
  const patch = (partial: Partial<FilterState>) => setFilters({ ...filters, ...partial });
  const toggleSpec = (spec: string): void => setSelected((prev) => (prev === spec ? null : spec));
  const selectedSpec = selected !== null ? report.specs.find((s) => s.spec === selected) : undefined;
  const selectedVisible = selected !== null && visible.some((s) => s.spec === selected) && selectedSpec !== undefined;
  const hasFlakeStats = Boolean(report.history?.flakes) || report.specs.some((spec) => spec.tags.includes('flaky'));
  const flakyCount = report.specs.filter((spec) => spec.tags.includes('flaky')).length;
  const hasHistoryTab = Boolean(report.history?.trend);

  const specsView = (
    <>
      <div className="flex flex-wrap items-center gap-2" data-testid="filter-bar">
        <div className="flex items-center gap-1">
          <Button size="sm" className="flux-chip" data-tier={filters.status === 'all' ? 'active' : 'inactive'} variant={filters.status === 'all' ? 'default' : 'ghost'} onClick={() => patch({ status: 'all' })}>
            all (<span className="flux-chip-count" data-testid="filter-count">{report.specs.length}</span>)
          </Button>
          {STATUS_ORDER.map((status) => (
            <Button
              key={status}
              size="sm"
              className="flux-chip"
              data-tier={filters.status === status ? 'active' : 'inactive'}
              variant={filters.status === status ? 'default' : 'ghost'}
              onClick={() => patch({ status })}
              data-testid={`filter-${status}`}
            >
              {statusLabel(status)} (<span className="flux-chip-count" data-testid="filter-count">{counts[status]}</span>)
            </Button>
          ))}
          {hasFlakeStats ? (
            <Button
              size="sm"
              className="flux-chip"
              data-tier={filters.tag === 'flaky' ? 'active' : 'inactive'}
              variant={filters.tag === 'flaky' ? 'default' : 'ghost'}
              onClick={() => patch({ tag: filters.tag === 'flaky' ? null : 'flaky' })}
              data-testid="filter-flaky"
            >
              flaky (<span className="flux-chip-count" data-testid="filter-count">{flakyCount}</span>)
            </Button>
          ) : (
            <Button size="sm" variant="ghost" disabled title="flaky 标记由 TR5 历史/flake 统计回填">flaky</Button>
          )}
        </div>
        <div className="relative">
          <SearchIcon className="flux-icon pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.query}
            placeholder="搜索 spec / 用例 / 错误文本（/ 聚焦）"
            className="w-64 pl-7"
            onChange={(event) => patch({ query: event.target.value })}
            data-testid="search-input"
          />
        </div>
        <Select value={filters.sort} onValueChange={(value) => patch({ sort: value as SortOrder })}>
          <SelectTrigger className="w-40" data-testid="sort-select"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="default">默认排序</SelectItem>
            <SelectItem value="duration-desc">时长降序</SelectItem>
            <SelectItem value="duration-asc">时长升序</SelectItem>
          </SelectContent>
        </Select>
        {tags.map((tag) => (
          <Badge
            key={tag}
            variant={filters.tag === tag ? 'default' : 'outline'}
            className="cursor-pointer flux-panel-transition"
            onClick={() => patch({ tag: filters.tag === tag ? null : tag })}
          >
            {tag}
          </Badge>
        ))}
      </div>
      {(report.unattributedExceptions ?? []).length > 0 ? (
        <div className="rounded-lg border bg-muted/30 p-2 text-xs text-muted-foreground" data-testid="unattributed">
          未归属异常 {report.unattributedExceptions!.length} 条：{report.unattributedExceptions!.map((e) => e.message ?? e.stackDigest ?? 'unknown').join(' · ')}
        </div>
      ) : null}
      <Table className="flux-report-card table-fixed overflow-hidden" data-testid="spec-table">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[88%]">spec</TableHead>
            <TableHead className="w-[12%] text-right">时长</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((spec) => (
            <TableRow
              key={spec.spec}
              className="flux-spec-row relative cursor-pointer flux-row-hover flux-panel-transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
              data-testid="spec-row"
              data-spec={spec.spec}
              data-selected={spec.spec === selected ? 'true' : undefined}
              role="button"
              tabIndex={0}
              aria-expanded={spec.spec === selected}
              onClick={() => toggleSpec(spec.spec)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  toggleSpec(spec.spec);
                }
              }}
            >
              <TableCell className="relative pl-4">
                <span aria-hidden className="flux-status-edge" data-status={spec.status} data-testid="spec-status-edge" />
                <div className="flux-spec-row-title font-mono">{spec.spec}</div>
                <div className="flux-spec-row-meta" data-testid="spec-row-meta">
                  <Badge variant={STATUS_BADGE_VARIANT[spec.status]} className="flux-status-badge mr-2" data-status={spec.status} data-testid="spec-status-badge">
                    {statusLabel(spec.status)}
                  </Badge>
                  <span className="mr-2">{spec.tests.length} {spec.tests.length === 1 ? 'case' : 'cases'}</span>
                  {spec.assertions ? (
                    <span className={spec.assertions.failed > 0 ? 'mr-2 text-fail' : 'mr-2'}>
                      {spec.assertions.passed}/{spec.assertions.passed + spec.assertions.failed} assertions
                    </span>
                  ) : null}
                  {spec.tags.map((tag) => (
                    <Badge key={tag} variant="outline" className="mr-1 h-4 px-1 text-[10px]" data-testid="spec-tag-badge">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap text-right font-mono text-xs tabular-nums">
                {spec.durationMs}ms
                {/* Duration share bar (PW-parity): relative speed read at a glance
                    across rows; pure prerendered width from data, hydration-safe. */}
                <div className="mt-1 h-1 w-full overflow-hidden rounded bg-muted" data-testid="duration-bar-track">
                  <div className="h-full rounded bg-muted-foreground/50" data-testid="duration-bar" style={{ width: `${Math.max(4, Math.round((spec.durationMs / maxDuration) * 100))}%` }} />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {visible.length === 0 ? (
        <EmptyState
          note="无匹配 spec（当前筛选条件下没有用例）"
          reason="试试清空搜索框、切换状态筛选或清除 tag 过滤。"
          testid="empty-list"
          action={{ label: '清除搜索并重置筛选', onClick: () => setFilters({ ...DEFAULT_FILTER_STATE }) }}
        />
      ) : null}
      {/* Detail only while its spec survives the active filter — keeping a failed
          spec's detail open under a "无匹配 spec" empty state read as a
          contradiction (scene 09). The selection is kept so clearing the filter
          restores the expanded detail. */}
      {selectedVisible ? <SpecDetail spec={selectedSpec} /> : null}
    </>
  );

  const passRate = report.total > 0 ? Math.round((report.passed / report.total) * 100) : 0;
  return (
    <div className="flux-report-surface mx-auto max-w-[1080px] p-4 space-y-6" data-testid="report-viewer">
      <section className="flux-report-card p-5 space-y-4" data-testid="summary-card">
        <header className="flex flex-wrap items-center gap-2" data-testid="summary-header">
          <h1 className="flux-type-page-title m-0" data-testid="page-title">Flux Test Report</h1>
          {report.runId ? <span className="font-mono text-xs text-muted-foreground">{report.runId}</span> : null}
          <span className="flex-1" />
          <Button
            variant="outline"
            size="sm"
            data-testid="theme-toggle"
            aria-pressed={mode === 'dark'}
            onClick={() => applyMode(mode === 'dark' ? 'light' : 'dark')}
          >
            {mode === 'dark' ? <MoonIcon className="flux-icon" /> : <SunIcon className="flux-icon" />}
            主题：{mode === 'dark' ? '暗' : '亮'}
          </Button>
        </header>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="stat-grid">
          <div className="flux-stat-card" data-tone={report.exitCode === 0 ? 'neutral' : 'fail'} data-testid="stat-card-exit">
            <p className="m-0 flux-type-meta text-muted-foreground">exit code</p>
            <p className={cn('m-0 flux-stat-value', report.exitCode === 0 ? '' : 'text-fail')} data-testid="exit-code">{report.exitCode}</p>
            <p className="m-0 flux-type-meta text-muted-foreground">{report.exitCode === 0 ? '全部通过' : '存在失败'}</p>
          </div>
          <div className="flux-stat-card" data-tone="pass" data-testid="stat-card-passed">
            <p className="m-0 flux-type-meta text-muted-foreground">passed</p>
            <p className="m-0 flux-stat-value">{report.passed}</p>
            <p className="m-0 flux-type-meta text-muted-foreground">通过率 {passRate}%</p>
          </div>
          <div className="flux-stat-card" data-tone={report.failed > 0 ? 'fail' : 'neutral'} data-testid="stat-card-failed">
            <p className="m-0 flux-type-meta text-muted-foreground">failed</p>
            <p className={cn('m-0 flux-stat-value', report.failed > 0 ? 'text-fail' : '')} data-testid="failed-value">{report.failed}</p>
            <p className="m-0 flux-type-meta text-muted-foreground">{report.total} total</p>
          </div>
          <div className="flux-stat-card" data-tone="neutral" data-testid="stat-card-duration">
            <p className="m-0 flux-type-meta text-muted-foreground">duration</p>
            <p className="m-0 flux-stat-value-muted font-mono tabular-nums">{formatDuration(report.durationMs)}</p>
          </div>
        </div>
        {/* duration stat card is the single owner of the total; the old trailing
            "total …" meta row duplicated it (same number, same view). */}
      </section>
      {hasHistoryTab ? (
        <Tabs defaultValue="specs" data-testid="report-tabs">
          <TabsList>
            <TabsTrigger value="specs" className="flux-tab-trigger" data-testid="tab-specs">用例 ({report.specs.length})</TabsTrigger>
            <TabsTrigger value="history" className="flux-tab-trigger" data-testid="tab-history">历史 ({report.history!.trend!.runsAnalyzed})</TabsTrigger>
          </TabsList>
          <TabsContent value="specs" className="space-y-4">
            <section className="flux-report-card p-5 space-y-3" data-testid="list-card">
              <h2 className="flux-type-section m-0" data-testid="list-section-title">用例列表</h2>
              {specsView}
            </section>
          </TabsContent>
          <TabsContent value="history"><HistoryPanel history={report.history!} /></TabsContent>
        </Tabs>
      ) : (
        <section className="flux-report-card p-5 space-y-3" data-testid="list-card">
          <h2 className="flux-type-section m-0" data-testid="list-section-title">用例列表</h2>
          {specsView}
        </section>
      )}
    </div>
  );
}
