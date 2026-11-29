import React, { useEffect, useState } from 'react';
import { Badge, Button, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs, TabsContent, TabsList, TabsTrigger } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import { collectTags, DEFAULT_FILTER_STATE, filterSpecs, parseFilterState, serializeFilterState, type FilterState, type SortOrder } from './filters.js';
import { STATUS_ORDER, countByStatus, type ViewerReport } from './types.js';
import { STATUS_BADGE_VARIANT, SpecDetail, statusLabel } from './spec-panels.js';
import { HistoryPanel } from './history-panel.js';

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
  const tags = collectTags(report.specs);
  const patch = (partial: Partial<FilterState>) => setFilters({ ...filters, ...partial });
  const toggleSpec = (spec: string): void => setSelected((prev) => (prev === spec ? null : spec));
  const hasFlakeStats = Boolean(report.history?.flakes) || report.specs.some((spec) => spec.tags.includes('flaky'));
  const flakyCount = report.specs.filter((spec) => spec.tags.includes('flaky')).length;
  const hasHistoryTab = Boolean(report.history?.trend);

  const specsView = (
    <>
      <div className="flex flex-wrap items-center gap-2" data-testid="filter-bar">
        <div className="flex items-center gap-1">
          <Button size="sm" variant={filters.status === 'all' ? 'default' : 'outline'} onClick={() => patch({ status: 'all' })}>all ({report.specs.length})</Button>
          {STATUS_ORDER.map((status) => (
            <Button key={status} size="sm" variant={filters.status === status ? 'default' : 'outline'} onClick={() => patch({ status })} data-testid={`filter-${status}`}>
              {statusLabel(status)} ({counts[status]})
            </Button>
          ))}
          {hasFlakeStats ? (
            <Button
              size="sm"
              variant={filters.tag === 'flaky' ? 'default' : 'outline'}
              onClick={() => patch({ tag: filters.tag === 'flaky' ? null : 'flaky' })}
              data-testid="filter-flaky"
            >
              flaky ({flakyCount})
            </Button>
          ) : (
            <Button size="sm" variant="outline" disabled title="flaky 标记由 TR5 历史/flake 统计回填">flaky</Button>
          )}
        </div>
        <Input
          value={filters.query}
          placeholder="搜索 spec / 用例 / 错误文本（/ 聚焦）"
          className="w-64"
          onChange={(event) => patch({ query: event.target.value })}
          data-testid="search-input"
        />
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
        <div className="rounded border p-2 text-xs text-muted-foreground" data-testid="unattributed">
          未归属异常 {report.unattributedExceptions!.length} 条：{report.unattributedExceptions!.map((e) => e.message ?? e.stackDigest ?? 'unknown').join(' · ')}
        </div>
      ) : null}
      <Table data-testid="spec-table">
        <TableHeader>
          <TableRow>
            <TableHead>spec</TableHead>
            <TableHead>状态</TableHead>
            <TableHead>时长</TableHead>
            <TableHead>用例数</TableHead>
            <TableHead>断言</TableHead>
            <TableHead>tag</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((spec) => (
            <TableRow
              key={spec.spec}
              className="cursor-pointer flux-panel-transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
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
              <TableCell className="font-mono text-xs">{spec.spec}</TableCell>
              <TableCell><Badge variant={STATUS_BADGE_VARIANT[spec.status]}>{statusLabel(spec.status)}</Badge></TableCell>
              <TableCell className="text-xs">{spec.durationMs}ms</TableCell>
              <TableCell className="text-xs">{spec.tests.length}</TableCell>
              <TableCell className="text-xs">{spec.assertions ? `${spec.assertions.passed}/${spec.assertions.passed + spec.assertions.failed}` : '-'}</TableCell>
              <TableCell className="text-xs">{spec.tags.join(', ')}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {visible.length === 0 ? <p className="text-sm text-muted-foreground" data-testid="empty-list">无匹配 spec</p> : null}
      {selected ? <SpecDetail spec={report.specs.find((s) => s.spec === selected)!} /> : null}
    </>
  );

  return (
    <div className="mx-auto max-w-6xl p-4 space-y-4" data-testid="report-viewer">
      <header className="flex flex-wrap items-center gap-2" data-testid="summary-header">
        <h1 className="text-lg font-semibold">Flux Test Report</h1>
        {report.runId ? <span className="font-mono text-xs text-muted-foreground">{report.runId}</span> : null}
        <Badge variant={report.exitCode === 0 ? 'default' : 'destructive'} data-testid="exit-code">exit {report.exitCode}</Badge>
        <span className="text-sm" data-testid="summary-counts">{report.passed} passed / {report.failed} failed / {report.total} total</span>
        <span className="text-xs text-muted-foreground">{report.durationMs}ms</span>
        <span className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          data-testid="theme-toggle"
          aria-pressed={mode === 'dark'}
          onClick={() => applyMode(mode === 'dark' ? 'light' : 'dark')}
        >
          主题：{mode === 'dark' ? '暗' : '亮'}
        </Button>
      </header>
      {hasHistoryTab ? (
        <Tabs defaultValue="specs" data-testid="report-tabs">
          <TabsList>
            <TabsTrigger value="specs" data-testid="tab-specs">用例 ({report.specs.length})</TabsTrigger>
            <TabsTrigger value="history" data-testid="tab-history">历史 ({report.history!.trend!.runsAnalyzed})</TabsTrigger>
          </TabsList>
          <TabsContent value="specs" className="space-y-4">{specsView}</TabsContent>
          <TabsContent value="history"><HistoryPanel history={report.history!} /></TabsContent>
        </Tabs>
      ) : (
        specsView
      )}
    </div>
  );
}
