import React, { useEffect, useState } from 'react';
import { Badge, Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Input, ScrollArea, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs, TabsContent, TabsList, TabsTrigger } from '@nop-chaos/ui';
import { cn } from '@nop-chaos/ui';
import { collectTags, DEFAULT_FILTER_STATE, filterSpecs, parseFilterState, serializeFilterState, type FilterState, type SortOrder } from './filters.js';
import { STATUS_ORDER, countByStatus, type ViewerCommand, type ViewerHistoryData, type ViewerReport, type ViewerSpec, type ViewerStatus } from './types.js';
import { FLAKE_BADGE_VARIANT, TREND_BADGE_VARIANT } from '../../flake-stats.js';

const STATUS_BADGE_VARIANT: Record<ViewerStatus, 'default' | 'destructive' | 'secondary' | 'outline'> = {
  passed: 'default',
  failed: 'destructive',
  timeout: 'destructive',
  'expected-failure': 'secondary',
};

function statusLabel(status: ViewerStatus): string {
  return status === 'expected-failure' ? 'expected-failure' : status;
}

async function copyText(text: string): Promise<'clipboard' | 'execCommand' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return 'clipboard';
    }
  } catch {
    // file:// or permission-denied — fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok ? 'execCommand' : 'failed';
  } catch {
    return 'failed';
  }
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [note, setNote] = useState('');
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        void copyText(text).then((channel) => {
          if (channel === 'failed') setNote('复制失败');
          else {
            setNote('已复制');
          }
          setTimeout(() => setNote(''), 1500);
        });
      }}
    >
      {note || label}
    </Button>
  );
}

function CommandTreeNode({ node, depth }: { node: ViewerCommand; depth: number }) {
  const [open, setOpen] = useState(depth < 2);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="pl-3">
      <CollapsibleTrigger className="text-left text-xs font-mono hover:underline">
        {node.children.length > 0 ? (open ? '▾' : '▸') : '·'} {node.kind}: {node.summary}
        {node.durationMs !== undefined ? ` (${node.durationMs}ms)` : ''}
      </CollapsibleTrigger>
      <CollapsibleContent>
        {node.children.map((child) => (
          <CommandTreeNode key={child.id} node={child} depth={depth + 1} />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

function CommandTree({ nodes }: { nodes: ViewerCommand[] }) {
  if (nodes.length === 0) return <p className="text-xs text-muted-foreground">无命令记录</p>;
  return (
    <div data-testid="command-tree">
      {nodes.map((node) => (
        <CommandTreeNode key={node.id} node={node} depth={0} />
      ))}
    </div>
  );
}

function ErrorDetail({ spec }: { spec: ViewerSpec }) {
  const message = spec.error?.message ?? spec.tests.find((t) => t.error)?.error?.message ?? '(无错误信息)';
  const stack = spec.error?.stack ?? spec.tests.find((t) => t.error?.stack)?.error?.stack;
  const frame = spec.codeFrame;
  return (
    <div className="space-y-3" data-testid="error-detail">
      <div className="flex items-center gap-2">
        <CopyButton text={`${message}${stack ? `\n${stack}` : ''}`} label="复制错误" />
        {frame ? <span className="text-xs text-muted-foreground">{frame.disclaimer}</span> : null}
      </div>
      <pre className="whitespace-pre-wrap rounded bg-muted p-3 text-xs font-mono" data-testid="error-message">{message}</pre>
      {stack ? <pre className="whitespace-pre-wrap rounded bg-muted p-3 text-xs font-mono" data-testid="error-stack">{stack}</pre> : null}
      {frame ? (
        <pre className="whitespace-pre rounded bg-muted p-3 text-xs font-mono" data-testid="code-frame">
          {frame.source}
        </pre>
      ) : null}
    </div>
  );
}

function ArtifactPanel({ spec }: { spec: ViewerSpec }) {
  return (
    <div className="space-y-4" data-testid="artifact-panel">
      <div>
        <p className="mb-2 text-sm font-medium">失败截图（单帧）</p>
        {spec.screenshot && !spec.screenshotMissing ? (
          <div>
            <img src={`artifacts/${spec.screenshot}`} alt={`failure screenshot of ${spec.spec}`} className="max-w-full rounded border" data-testid="screenshot-img" />
            <p className="mt-1 text-xs text-muted-foreground">TR2 采集为单帧失败截图；before/after 双帧对比位为占位说明，双帧采集回补随 TR2 Deferred 触发。</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{spec.screenshotMissing ? `截图文件缺失：${spec.screenshot}` : '本 spec 无失败截图'}</p>
        )}
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">视频关键帧</p>
        <p className="text-xs text-muted-foreground">{spec.video && !spec.videoMissing ? `关键帧 JSON：artifacts/${spec.video}` : spec.videoMissing ? `关键帧文件缺失：${spec.video}` : '未记录（--video 默认关）'}</p>
      </div>
    </div>
  );
}

function ConsolePanel({ spec }: { spec: ViewerSpec }) {
  return (
    <div data-testid="console-panel">
      {spec.consoleTruncated ? <Badge variant="outline" className="mb-2">条目已截断（超出内联上限）</Badge> : null}
      {spec.console.length === 0 ? (
        <p className="text-xs text-muted-foreground">无 console 记录</p>
      ) : (
        <ScrollArea className="max-h-72 rounded border">
          <pre className="p-2 text-xs font-mono whitespace-pre-wrap">{spec.console.map((entry) => `[${entry.type}] ${entry.text}`).join('\n')}</pre>
        </ScrollArea>
      )}
    </div>
  );
}

function NetworkPanel({ spec }: { spec: ViewerSpec }) {
  return (
    <div data-testid="network-panel">
      {spec.networkTruncated ? <Badge variant="outline" className="mb-2">条目已截断（超出内联上限）</Badge> : null}
      {spec.network.length === 0 ? (
        <p className="text-xs text-muted-foreground">无 network 记录</p>
      ) : (
        <ScrollArea className="max-h-72 rounded border">
          <pre className="p-2 text-xs font-mono whitespace-pre-wrap">{spec.network.map((entry) => `${entry.method} ${entry.status} ${entry.url}`).join('\n')}</pre>
        </ScrollArea>
      )}
    </div>
  );
}

function SpecDetail({ spec }: { spec: ViewerSpec }) {
  return (
    <div className="rounded-lg border p-4 space-y-4" data-testid="spec-detail">
      <div className="flex items-center gap-2 flex-wrap">
        <Badge variant={STATUS_BADGE_VARIANT[spec.status]}>{statusLabel(spec.status)}</Badge>
        <span className="font-mono text-sm">{spec.spec}</span>
        <span className="text-xs text-muted-foreground">{spec.durationMs}ms</span>
        {spec.tags.map((tag) => (
          <Badge key={tag} variant="outline">{tag}</Badge>
        ))}
        {spec.assertions ? (
          <span className="text-xs text-muted-foreground">断言 {spec.assertions.passed} 通过 / {spec.assertions.failed} 失败</span>
        ) : null}
      </div>
      <Tabs defaultValue="error">
        <TabsList>
          <TabsTrigger value="error">错误</TabsTrigger>
          <TabsTrigger value="console">Console</TabsTrigger>
          <TabsTrigger value="network">Network</TabsTrigger>
          <TabsTrigger value="screenshot">截图</TabsTrigger>
          <TabsTrigger value="commands">命令树</TabsTrigger>
        </TabsList>
        <TabsContent value="error"><ErrorDetail spec={spec} /></TabsContent>
        <TabsContent value="console"><ConsolePanel spec={spec} /></TabsContent>
        <TabsContent value="network"><NetworkPanel spec={spec} /></TabsContent>
        <TabsContent value="screenshot"><ArtifactPanel spec={spec} /></TabsContent>
        <TabsContent value="commands">
          {spec.tests.map((test) => (
            <div key={test.title} className="mb-3">
              <p className={cn('text-sm', test.status === 'passed' ? 'text-muted-foreground' : 'font-medium')}>{test.title} ({test.durationMs}ms)</p>
              <CommandTree nodes={test.commands ?? []} />
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function HistoryPanel({ history }: { history: ViewerHistoryData }) {
  const trend = history.trend;
  const flakes = history.flakes ?? [];
  const maxDuration = trend && trend.maxDurationMs > 0 ? trend.maxDurationMs : 1;
  return (
    <div className="space-y-6" data-testid="history-panel">
      {trend ? (
        <section className="space-y-3" data-testid="trend-summary">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold">时长趋势（近 {trend.runsAnalyzed} 次 / 窗口 {trend.window}）</h2>
            <Badge variant={TREND_BADGE_VARIANT[trend.direction]} data-testid="trend-direction">
              {trend.direction} ({trend.deltaRatio >= 0 ? '+' : ''}{Math.round(trend.deltaRatio * 100)}%)
            </Badge>
            <span className="text-xs text-muted-foreground">
              avg {trend.avgDurationMs}ms · min {trend.minDurationMs}ms · max {trend.maxDurationMs}ms
            </span>
          </div>
          {trend.series.length === 0 ? (
            <p className="text-xs text-muted-foreground">暂无历史运行记录</p>
          ) : (
            <div className="space-y-1.5 rounded border p-3" data-testid="trend-series">
              {trend.series.map((point) => {
                const widthPct = Math.max(4, Math.round((point.durationMs / maxDuration) * 100));
                return (
                  <div key={point.runId} className="flex items-center gap-2 text-xs">
                    <span className="w-44 truncate font-mono text-muted-foreground" title={point.runId}>{point.runId}</span>
                    <div className="h-2.5 flex-1 rounded bg-muted overflow-hidden">
                      <div
                        className={cn('h-full rounded', point.failed > 0 ? 'bg-destructive' : 'bg-primary')}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="w-16 text-right font-mono">{point.durationMs}ms</span>
                    <Badge variant={point.failed > 0 ? 'destructive' : 'secondary'}>
                      {point.passed}/{point.total}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {trend ? (
        <section className="space-y-2" data-testid="failure-top-section">
          <h2 className="text-sm font-semibold">失败 Top 列表</h2>
          {trend.failureTop.length === 0 ? (
            <p className="text-xs text-muted-foreground">窗口内无失败 spec</p>
          ) : (
            <Table data-testid="failure-top-table">
              <TableHeader>
                <TableRow>
                  <TableHead>spec</TableHead>
                  <TableHead>失败次数</TableHead>
                  <TableHead>运行次数</TableHead>
                  <TableHead>失败率</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trend.failureTop.map((item) => (
                  <TableRow key={item.spec}>
                    <TableCell className="font-mono text-xs">{item.spec}</TableCell>
                    <TableCell className="text-xs">{item.failures}</TableCell>
                    <TableCell className="text-xs">{item.runs}</TableCell>
                    <TableCell className="text-xs">{Math.round(item.failRate * 100)}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </section>
      ) : null}

      {flakes.length > 0 ? (
        <section className="space-y-2" data-testid="flake-stats-section">
          <h2 className="text-sm font-semibold">Flake 分类统计（窗口 {history.window}）</h2>
          <Table data-testid="flake-stats-table">
            <TableHeader>
              <TableRow>
                <TableHead>spec</TableHead>
                <TableHead>分类</TableHead>
                <TableHead>flake 率</TableHead>
                <TableHead>失败/总计</TableHead>
                <TableHead>切换次数</TableHead>
                <TableHead>序列</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {flakes.map((stat) => (
                <TableRow key={stat.spec}>
                  <TableCell className="font-mono text-xs">{stat.spec}</TableCell>
                  <TableCell>
                    <Badge variant={FLAKE_BADGE_VARIANT[stat.classification]}>{stat.classification}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">{Math.round(stat.flakeRate * 100)}%</TableCell>
                  <TableCell className="text-xs">{stat.failed}/{stat.runs}</TableCell>
                  <TableCell className="text-xs">{stat.transitions}</TableCell>
                  <TableCell className="font-mono text-xs">{stat.history.map((h) => (h === 'pass' ? 'P' : 'F')).join('')}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      ) : null}
    </div>
  );
}

export function ReportViewerApp({ report }: { report: ViewerReport }) {
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTER_STATE);
  const [selected, setSelected] = useState<string | null>(null);
  // URL-hash persistence applies after mount only — the prerendered markup uses
  // default state so hydration never mismatches; hash wins once interactive.
  // Deferred a frame like the ui carousel precedent: synchronous setState in an
  // effect body triggers a cascading render (react-hooks/set-state-in-effect).
  useEffect(() => {
    const defer = (fn: () => void): void => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(fn);
      else setTimeout(fn, 0);
    };
    defer(() => setFilters(parseFilterState(window.location.hash)));
  }, []);
  useEffect(() => {
    const serialized = serializeFilterState(filters);
    const next = serialized ? `#${serialized}` : '';
    if (window.location.hash !== next) window.history.replaceState(null, '', next || window.location.pathname);
  }, [filters]);
  const counts = countByStatus(report.specs);
  const visible = filterSpecs(report.specs, filters);
  const tags = collectTags(report.specs);
  const patch = (partial: Partial<FilterState>) => setFilters({ ...filters, ...partial });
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
          placeholder="搜索 spec / 用例 / 错误文本"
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
            className="cursor-pointer"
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
              className="cursor-pointer"
              data-testid="spec-row"
              data-spec={spec.spec}
              onClick={() => setSelected(spec.spec === selected ? null : spec.spec)}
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
