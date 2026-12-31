/**
 * DeepSeek Harness replica (M1-WI1 skeleton + M1-WI2 tool windows) scope data.
 *
 * Split out of page-data.ts following the page-data-mes.ts precedent:
 * page-data.ts sits near the oversized-file threshold, so per-page fixture
 * blocks live in their own module and page-data.ts keeps only the merge point.
 *
 * Fixture families:
 * - WI1: session list (ai-conversations), static ai-bubble messages,
 *   right-panel tab copy.
 * - WI2: ai-tool-call fixtures in the four harness states
 *   (preparing→disabled gate / running / success / failed + exit code),
 *   diff-view files, read/search/web static blocks, code-highlight markdown,
 *   steering pending bubble, turn folding (turn-1 process body) fixtures.
 */

const DSH_TS = 1_765_500_000_000;

export const DEEPSEEK_HARNESS_CONSOLE_PAGE_DATA = {
  activeConversationId: 'dsh-conv-1',
  // M2-WI1: controlled view-tabs axis (chat | trace) — tabs bind via
  // valueOwnership:'scope' + valueStatePath.
  dshActiveView: 'chat',
  dshConversations: [
    {
      id: 'dsh-conv-1',
      title: '重构消息流骨架',
      createdAt: DSH_TS,
      updatedAt: DSH_TS + 1200,
      group: 'nop-chaos-flux-master',
      status: 'idle',
      updatedLabel: '刚刚',
    },
    {
      id: 'dsh-conv-2',
      title: '排查工具行三态回归',
      createdAt: DSH_TS - 86_400_000,
      updatedAt: DSH_TS - 86_400_000 + 3000,
      group: 'nop-chaos-flux-master',
      status: 'unread',
      updatedLabel: '1 分钟',
    },
    {
      id: 'dsh-conv-3',
      title: '新会话',
      createdAt: DSH_TS - 2 * 86_400_000,
      updatedAt: DSH_TS - 2 * 86_400_000,
      group: 'nop-chaos-flux-master',
      updatedLabel: '1 个月',
    },
  ],
  dshMsgUser1: {
    id: 'dsh-msg-user-1',
    role: 'user',
    content: '帮我梳理三栏 harness 骨架的实现顺序。',
    metadata: { createdAt: DSH_TS },
  },
  dshMsgAssistant1: {
    id: 'dsh-msg-assistant-1',
    role: 'assistant',
    content:
      '建议按 **左栏会话列表 → 中间消息流 → 右侧工具面板** 的顺序推进：左栏只需要静态会话条目；中间消息流先落 user 气泡与 assistant 正文，再补 reasoning 折叠；右侧面板用 tabs 承载终端 / 差异 / 文档 mock 内容。',
    metadata: { createdAt: DSH_TS + 4000, model: 'deepseek-v4-pro' },
  },
  dshMsgUser2: {
    id: 'dsh-msg-user-2',
    role: 'user',
    content: 'reasoning 折叠行放在哪一层？',
    metadata: { createdAt: DSH_TS + 8000 },
  },
  dshMsgAssistant2: {
    id: 'dsh-msg-assistant-2',
    role: 'assistant',
    content:
      '放在消息流顶部、第一条 user 气泡之前，用 `collapse` 渲染为独立 disclosure — 与 harness 的 ReasoningRow 逐块独立折叠语义一致。',
    metadata: { createdAt: DSH_TS + 12_000, model: 'deepseek-v4-pro' },
  },
  // M2-WI2: rich-content turn — one assistant message exercising all five
  // embed forms (GFM table / LaTeX / mermaid fence / inline SVG / HTML block)
  // through the ai-bubble markdown pipeline.
  dshMsgUser3: {
    id: 'dsh-msg-user-3',
    role: 'user',
    content: '整理一份富内容简报：把五种嵌入形态（表格、公式、图表、内联 SVG、HTML）各放一个实例，我逐项核对渲染效果。',
    metadata: { createdAt: DSH_TS + 16_000 },
  },
  dshMsgAssistant3: {
    id: 'dsh-msg-assistant-3',
    role: 'assistant',
    content: [
      '好的，下面这份简报依次覆盖五种嵌入形态，均为本管线真实渲染：',
      '',
      '**表 1 · 富内容渲染对照**',
      '',
      '| 嵌入形态 | 管线节点 | 状态 |',
      '| --- | --- | --- |',
      '| 表格 | remark-gfm | 内置 |',
      '| 公式 | remark-math + rehype-katex | 内置 |',
      '| 图表 | mermaid 懒加载 | 内置 |',
      '| 内联 SVG | sanitize svg profile | 放行 |',
      '| HTML | rehype-raw 受控子集 | 内置 |',
      '',
      '行内公式的常见量级是 $O(n \\log n)$，块级公式如准确率定义：',
      '',
      '$$',
      '\\mathrm{accuracy} = \\frac{TP + TN}{TP + TN + FP + FN}',
      '$$',
      '',
      '**架构图（mermaid）**',
      '',
      '```mermaid',
      'flowchart LR',
      '  A[用户输入] --> B[Schema 编译]',
      '  B --> C[Flux Runtime]',
      '  C --> D{AI 渲染器}',
      '  D --> E[Markdown 管线]',
      '  E --> F[五类嵌入输出]',
      '```',
      '',
      '**内联 SVG 示意**',
      '',
      '<svg class="dsh-inline-svg" width="220" height="56" viewBox="0 0 220 56" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="管线示意：markdown 到 KaTeX">',
      '  <rect x="4" y="12" width="96" height="32" rx="8" fill="#4176e6"/>',
      '  <text x="52" y="32" text-anchor="middle" fill="#ffffff" font-size="13">markdown</text>',
      '  <path d="M104 28 L128 28" stroke="#94a3b8" stroke-width="2"/>',
      '  <rect x="132" y="12" width="84" height="32" rx="8" fill="#22c55e"/>',
      '  <text x="174" y="32" text-anchor="middle" fill="#ffffff" font-size="13">KaTeX</text>',
      '</svg>',
      '',
      '<div class="dsh-html-callout" style="margin:12px 0;padding:12px 16px;border:1px solid #4176e6;border-radius:10px;background:rgba(65,118,230,0.08)">',
      '  <strong>HTML 卡片</strong>：由 <code>rehype-raw</code> 渲染的受控子集 —— 事件处理器与危险 URI 已被剥离。',
      '</div>',
    ].join('\n'),
    metadata: { createdAt: DSH_TS + 20_000, model: 'deepseek-v4-pro' },
  },
  dshPanelTerminal:
    '$ flux build\n✓ 42 modules transformed in 1.8s\n$ flux test --grep reasoning\n✓ 12 passed',
  dshPanelDiff:
    'packages/flux-renderers-ai/src/renderers/ai-bubble/index.tsx\n+18 −4\npackages/flux-renderers-ai/src/schemas.ts\n+6 −0',
  dshPanelDoc:
    'M1-WI1 交付范围：三栏框架、静态消息流（user 气泡 ×2、assistant 正文 ×2、reasoning 折叠行）与 EmptyHero 空态。工具行三态归 M1-WI2。',

  // ── WI2: ai-tool-call fixtures (native statuses running|success|failed,
  // preparing maps to the P2-5 `disabled` gate, not a status value) ──
  dshToolPreparing: {
    index: 0,
    id: 'dsh-call-preparing',
    type: 'function',
    function: {
      name: 'read_file',
      arguments: '{"path":"apps/playground/src/complex-pages/deepseek-replica.css"}',
    },
  },
  dshToolPreparingState: { status: 'running' },
  dshToolRunning: {
    index: 1,
    id: 'dsh-call-running',
    type: 'function',
    function: {
      name: 'run_command',
      arguments: '{"command":"pnpm --filter @nop-chaos/flux-runtime test"}',
    },
  },
  dshToolRunningState: { status: 'running' },
  dshToolTerminalOk: {
    index: 2,
    id: 'dsh-call-terminal-ok',
    type: 'function',
    function: {
      name: 'run_command',
      arguments: '{"command":"pnpm build && pnpm typecheck"}',
    },
  },
  dshToolTerminalOkState: { status: 'success', result: 'exit 0 · 42 modules transformed in 1.8s' },
  dshToolTerminalError: {
    index: 3,
    id: 'dsh-call-terminal-error',
    type: 'function',
    function: {
      name: 'run_command',
      arguments: '{"command":"node scripts/deploy.mjs --dry-run"}',
    },
  },
  dshToolTerminalErrorState: { status: 'failed', result: 'node: internal/modules/cannot find' },

  // diff-view expansion body (DiffFileMeta[] — see flux-renderers-content)
  dshDiffFiles: [
    {
      fileName: 'apps/playground/src/complex-pages/deepseek-replica.css',
      status: 'modified',
      language: 'css',
      oldContent:
        '.dsh-tool-row {\n  border: 1px solid #ddd;\n}\n',
      newContent:
        '.dsh-tool-row {\n  border: var(--dsh-repl-hairline);\n  border-radius: 8px;\n}\n',
    },
    {
      fileName: 'apps/playground/src/complex-pages/page-data-deepseek.ts',
      status: 'added',
      language: 'typescript',
      oldContent: '',
      newContent:
        'export const DEEPSEEK_HARNESS_CONSOLE_PAGE_DATA = {\n  activeConversationId: \'dsh-conv-1\',\n};\n',
    },
  ],

  // file-read expansion body: line-numbered source excerpt
  dshReadLines: [
    '  1  import { Badge } from \'@nop-chaos/ui\';',
    '  2  ',
    '  3  export function ExitCodeBadge({ code }: { code: number }) {',
    '  4    return <Badge level={code === 0 ? \'success\' : \'danger\'}>exit {code}</Badge>;',
    '  5  }',
  ].join('\n'),

  // search expansion body: truncated match lines + hit counts
  dshSearchMatches: [
    '3 matches in 2 files',
    'deepseek-replica.css:16:   --dsh-repl-brand-blue: rgb(65, 118, 230);',
    'deepseek-replica.css:22:   --dsh-repl-status-green: rgb(34, 197, 94);',
    'design.md:140: 页面 CSS 定义 --dsh-repl-* 变量',
  ].join('\n'),

  // web expansion body: fetched excerpt
  dshWebExcerpt:
    'GET https://example.com/docs/flux-renderers · 200 · 12ms\n\n'
    + '“Flux renderers are declarative schema nodes compiled into closures; each '
    + 'renderer reads resolved props, meta and regions from the runtime.”',

  // code-highlight expansion body: markdown fenced block (markdown renderer
  // code-highlight path — see flux-renderers-content markdown-code-highlight)
  dshCodeMarkdown: [
    '```ts',
    'export function resolveSubmitMode(mode: string, draft: string) {',
    "  if (mode === 'running') return draft ? 'steer' : 'stop';",
    "  return draft ? 'send' : 'idle';",
    '}',
    '```',
  ].join('\n'),

  // turn folding: turn-1 completed process body (folded disclosure content)
  dshTurn1Reasoning:
    '用户希望先看到三栏骨架与静态消息类型。我先确认左栏会话列表的数据形状，再组装中间消息流，最后接上右侧面板 tabs。',
  dshTurn1TerminalOut: '$ flux build\n✓ 42 modules transformed in 1.8s\n$ pnpm typecheck\n✓ exit 0',
  dshDiffFilesTurn1: [
    {
      fileName: 'docs/components/deepseek-harness-replica/design.md',
      status: 'modified',
      language: 'markdown',
      oldContent: '# DeepSeek Harness Replica — 复杂页面示例设计\n',
      newContent: '# DeepSeek Harness Replica — 复杂页面示例设计\n\n## 4. Flux 复刻映射\n',
    },
  ],

  // steering pending bubble (running insert, awaiting durable node)
  dshMsgSteering: {
    id: 'dsh-msg-steering',
    role: 'user',
    content: '顺手把终端行加上退出码徽标。',
    metadata: { createdAt: DSH_TS + 14_000 },
  },

  // context disclosure bodies (instructions / notice forms)
  dshContextInstructions:
    '指令上下文：回答保持简短；工具调用前先说明意图；遵循 deepseek-replica.css 的 token 层约定。',
  dshContextNotice:
    '通知上下文：本次会话从父会话 dsh-parent-42 fork，历史消息按 inherited-history 分隔行标注。',

  // ── WI3: composer control surface + three-branch submit state machine ──
  // Assumption (recorded per plan): the page is NOT inside an `ai-chat`
  // subtree (`useAiChatContext()` returns null), so `ai-sender` submits via
  // schema `onSubmit` and stop via schema `onCancel`; the page-level mock
  // actions below own the whole echo lifecycle.
  dshModelId: 'deepseek-v4-pro',
  dshPlanMode: false,
  dshContextUsed: 62,
  // M3-WI2: composer capsule presentation state — slash-command menu is
  // NON-RESIDENT (opened by the "+" round button or a "/" in the draft),
  // the context ring panel toggles below the capsule card, and the question
  // card supports minimize.
  dshCommandMenuOpen: false,
  dshContextPanelOpen: false,
  dshQuestionMinimized: false,
  // idle → running (mock turn after send) → recoverable (Stop) → idle (Continue)
  dshRunState: 'idle',
  dshEchoSeq: 0,
  dshEchoMessages: [] as Array<Record<string, unknown>>,
  dshEchoStaging: null as unknown,
  dshDraft: '',
  dshSteerNote: '（运行中插话 · steering pending）',

  // ── WI3: HITL takeover state (approval / question / answered phases) ──
  // 'none' | 'approval' | 'question' | 'answered' — takeover replaces the
  // composer region via conditional render; requestKey resets card state.
  dshTakeover: 'none',
  dshRequestKey: 0,
  dshApprovalDecision: '',
  // remembered choice from the "remember" checkbox ('' | 'approve' | 'reject')
  dshApprovalRemembered: '',
  dshRememberChoice: false,
  dshApprovalToolCall: {
    index: 9,
    id: 'dsh-call-approval',
    type: 'function',
    function: {
      name: 'run_command',
      arguments: '{"command":"pnpm deploy --env=prod"}',
    },
  },
  dshApprovalToolCallState: { status: 'running', approval: 'pending' },
  dshQuestionAnswer: '',
  dshQuestionReplied: '',

  // ── M2-WI1: trajectory view (trace tab) fixture — ≥2 turns, records derive
  // from the mock messages/tool rows of the chat flow ──
  dshTrajDurationMode: 'duration',
  dshTrajCollapseTurns: false,
  dshTrajCollapseCalls: false,
  dshTrajCollapseSubtools: false,
  dshTrajSearch: '',
  dshTrajectoryTurns: [
    {
      index: 1,
      time: '12.8s',
      records: [
        { kind: 'system', label: '系统', text: '会话初始化 · 继承父会话 dsh-parent-42 上下文', time: '00:00.1' },
        { kind: 'user', label: '输入', text: '帮我梳理三栏 harness 骨架的实现顺序。', time: '00:00.3' },
        { kind: 'context', label: '上下文', text: '指令与通知 2.1k tokens 注入', time: '00:00.5' },
        {
          kind: 'message',
          label: '输出',
          text: '建议按 左栏会话列表 → 中间消息流 → 右侧工具面板 的顺序推进。',
          time: '00:04.2',
        },
        {
          kind: 'tool',
          label: 'run_command',
          text: 'pnpm build && pnpm typecheck',
          resultText: 'exit 0 · 42 modules transformed in 1.8s',
          time: '00:06.0',
        },
        { kind: 'goal', label: '目标', text: '复刻 DeepSeek Harness 会话界面 · 来源 Round 1', time: '00:12.8' },
      ],
    },
    {
      index: 2,
      time: '9.4s',
      records: [
        { kind: 'user', label: '输入', text: 'reasoning 折叠行放在哪一层？', time: '00:00.2' },
        {
          kind: 'message',
          label: '输出',
          text: '放在消息流顶部、第一条 user 气泡之前，用 collapse 渲染为独立 disclosure。',
          time: '00:03.1',
        },
        { kind: 'tool', label: 'grep', text: '--dsh-repl-brand-blue', resultText: '3 matches in 2 files', time: '00:05.4' },
        {
          kind: 'tool',
          label: 'edit_file',
          text: 'deepseek-replica.css',
          resultText: '+2 −1 · design tokens applied',
          time: '00:07.8',
        },
        {
          kind: 'subtool',
          label: '子调用',
          text: 'read_file page-data-deepseek.ts L1–L5',
          resultText: '5 lines',
          time: '00:08.2',
        },
      ],
    },
  ],

  // ── M2-WI1: ContextMeter breakdown (sums to 62% of the 128k window) ──
  dshContextBreakdown: {
    systemTokens: 18_400,
    toolsTokens: 21_000,
    messageTokens: 39_960,
    usedTokens: 79_360,
    contextWindow: 128_000,
  },

  // ── M2-WI1: GoalBar state (/goal command / edit / pause / clear) ──
  dshGoal: {
    objective: '复刻 DeepSeek Harness 会话界面并对齐 55 项 parity 清单',
    phase: 'active',
  },
  dshGoalEditing: false,
  dshGoalDraft: '',
};
