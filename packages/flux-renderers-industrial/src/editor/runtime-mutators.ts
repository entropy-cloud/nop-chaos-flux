import type { ScadaConfig, ScadaSymbolNode } from '../serialization/config-types.js';
import type { ScadaConfigDiff } from '../serialization/config-types.js';
import {
  cloneConfigSnapshot,
  applyPatchToWorkingNode,
  recomputeLinkagesForMovedNode,
  findNodeInWorking,
  collectAllSymbols,
  pruneDanglingConnections,
} from './editor-working-helpers.js';
import { resetSession } from './editor-session.js';
import type { ConnectionWriteResult } from './connection/connection-adapter.js';
import { parseScadaConfig } from '../serialization/parse.js';
import { validateScadaConfig } from '../serialization/validate.js';
import { serializeScadaConfig } from '../serialization/serialize.js';
import { errorMessage } from '../renderer/scada-errors.js';
import type { EditorOperationKind } from './undo-redo/undo-stack.js';
import type { EditorRuntimeContext } from './runtime-factories.js';

/**
 * runtime mutators + session ops（plan 2026-08-07-1835-2 Phase 1 / multi P1-03）：
 * 从 `use-editor-engine.ts` 抽出的 9 mutators（闭包稳定 ctx）+ save/load/switchMode/setSelection/clearSelection。
 * 机械迁移，行为不变；undo 栈 + working copy 写回经 ctx 共享。
 */

export interface EditorRuntimeMutators {
  updateWorkingNode: (nodeId: string, patch: Partial<ScadaSymbolNode>) => void;
  /** 写入 pipe-junction custom.connections（内部，经 connection-wiring / test-handle 消费）。 */
  writeConnection: (
    junctionId: string,
    connections: ConnectionWriteResult['connections'],
  ) => void;
  /** 返回 resolved id（resolveUniqueNodeId 产物；plan 531 S2：drop 后自动选中需拿回真实 id）。 */
  addWorkingSymbol: (node: ScadaSymbolNode) => string;
  /** 批量 nudge（方向键位移；P2-4 同款：单 snapshot + 单 pushOperation = 1 undo entry）。 */
  nudgeWorkingSymbols: (ids: string[], dx: number, dy: number) => void;
  removeWorkingSymbol: (nodeId: string | string[]) => void;
  undo: () => void;
  redo: () => void;
  groupSymbols: (nodeIds: string[]) => void;
  ungroupSymbols: (groupId: string | string[]) => void;
  switchMode: (mode: 'edit' | 'preview') => void;
  setSelection: (nodeIds: string[]) => void;
  clearSelection: () => void;
  save: () => string;
  load: (input: string | ScadaConfig) => void;
}

export function buildRuntimeMutators(ctx: EditorRuntimeContext): EditorRuntimeMutators {
  const { engine, session, undoRedo, latest, synced, notifySession, setSessionSelection, syncWorkingCopy, reconcileEditorTargets } = ctx;

  // V12e 族2 (G5-R2-视角3-03)：preview 态只读——写入口 mutator 全部 no-op。
  // 交互层（InteractionOverlay）已挡住手势通道；此处闭合程序化通道
  // （test handle / component handle / clipboard paste / undo-redo 句柄）。
  // 读/选择/模式/存取通道（setSelection/clearSelection/switchMode/save/load）不门控。
  const editingBlockedInPreview = (): boolean => session.mode === 'preview';

  const writeConnection = (
    junctionId: string,
    connections: ConnectionWriteResult['connections'],
  ) => {
    if (editingBlockedInPreview() || undoRedo.isInTransaction) return;
    const junctionNode = findNodeInWorking(session.workingConfig.symbols, junctionId);
    if (!junctionNode) return;
    const prevSnapshot = cloneConfigSnapshot(session.workingConfig);
    applyPatchToWorkingNode(session, junctionId, {
      custom: { ...junctionNode.custom, connections },
    });
    undoRedo.pushOperation('connection-update', prevSnapshot, session.workingConfig);
    syncWorkingCopy();
    notifySession();
  };

  const updateWorkingNode = (nodeId: string, patch: Partial<ScadaSymbolNode>) => {
    if (editingBlockedInPreview() || undoRedo.isInTransaction) return;
    const prevSnapshot = cloneConfigSnapshot(session.workingConfig);
    applyPatchToWorkingNode(session, nodeId, patch);
    // 图元移动联动（design-connection.md §4.4 + §4.5）：仅当几何字段变更时重算指向该节点 / 该节点持有的 connection.x/y。
    if (patch.x !== undefined || patch.y !== undefined || patch.width !== undefined || patch.height !== undefined) {
      recomputeLinkagesForMovedNode(session, nodeId);
    }
    // 入栈（update-symbol；property-edit 经 tryCoalesce 合并连续同字段编辑，design-undo-redo.md §4.4）。
    undoRedo.pushOperation('update-symbol', prevSnapshot, session.workingConfig);
    syncWorkingCopy();
    notifySession();
  };

  const addWorkingSymbol = (node: ScadaSymbolNode) => {
    // plan 531 S2：返回 resolved id；preview/事务门控早退返回空串（调用方以 truthy 判定再选中）。
    if (editingBlockedInPreview() || undoRedo.isInTransaction) return '';
    const prevSnapshot = cloneConfigSnapshot(session.workingConfig);
    // plan 2026-08-08-1809-2 Phase 1 / F3：拖拽落点 / palette 点击的 id 由组件内不重置的 idCounter 生成，
    // 与 working copy 已装入图元碰撞 → tree-registry last-write-wins 静默覆盖。此处把去重收敛进单一 owner
    // （addWorkingSymbol），对齐 groupSymbols（runtime-mutators.ts:134-139）/ clipboard paste（clipboard.ts）
    // 的碰撞自增纪律——所有进入 working copy 的 add 路径（drop / palette click / test handle / component handle）
    // 都不再产出重复 id。
    const existingIds = new Set(collectAllSymbols(session.workingConfig.symbols).map((s) => s.id));
    const resolvedNode = resolveUniqueNodeId(node, existingIds);
    session.workingConfig.symbols = [...session.workingConfig.symbols, resolvedNode];
    undoRedo.pushOperation('add-symbol', prevSnapshot, session.workingConfig);
    syncWorkingCopy();
    notifySession();
    return resolvedNode.id;
  };

  // plan 531 S2 Phase 3：方向键 nudge 批量单 diff（对齐 P2-4 removeWorkingSymbol(string[]) 纪律）——
  // 此前键盘层对 selection 逐 id 调 updateWorkingNode（每调用 1 snapshot + 1 push），N 元选中一次
  // nudge 产 N undo entry。此处单 snapshot → 逐 id applyPatch + 连线联动重算 → 单 push（1 entry）。
  // 仅改 UX 入口聚合，undoStack 事务核心与逆计算不触碰（HCA10 边界）。
  const nudgeWorkingSymbols = (ids: string[], dx: number, dy: number) => {
    if (ids.length === 0) return;
    if (editingBlockedInPreview() || undoRedo.isInTransaction) return;
    const prevSnapshot = cloneConfigSnapshot(session.workingConfig);
    for (const id of ids) {
      const node = findNodeInWorking(session.workingConfig.symbols, id);
      if (!node) continue;
      applyPatchToWorkingNode(session, id, { x: (node.x ?? 0) + dx, y: (node.y ?? 0) + dy });
      recomputeLinkagesForMovedNode(session, id);
    }
    undoRedo.pushOperation('update-symbol', prevSnapshot, session.workingConfig);
    syncWorkingCopy();
    notifySession();
  };

  const removeWorkingSymbol = (nodeId: string | string[]) => {
    // plan 2026-08-08-1931-1 Phase 3 / P2-4：接受 string | string[]——
    // 单 id 透传既有 single-id 语义（1 snapshot + 1 push）；多 id 批量去重在单次 snapshot/push 内完成，
    // 使 N 元选中删除产 1 undo entry（一次 undo 全恢复），而非 N entry。
    // 与 transform-move 拖拽的事务式单 push（runtime-factories.ts handleTransformEnd）同形。
    const ids = Array.isArray(nodeId) ? nodeId : [nodeId];
    if (ids.length === 0) return;
    if (editingBlockedInPreview() || undoRedo.isInTransaction) return;
    const prevSnapshot = cloneConfigSnapshot(session.workingConfig);
    // plan 2026-08-08-1809-3 Phase 2 / P1-4：递归解链——detachNodesRecursive 从任意深度（顶层或
    // group.children）批量解链匹配节点（与 collectAllSymbols 解析嵌套 id 的纪律对称，CV-delete-nested）。
    // group 节点经 `{...node, children: ...}` 重建保持上层 immutability 纪律。
    const idSet = new Set(ids);
    let nextSymbols = detachNodesRecursive(session.workingConfig.symbols, idSet);
    // plan 2026-08-08-1910-2 Phase 4 / A8：prune 其它 junction 上 target∈被删集 的 connection 声明，
    // 防保存后永久 dangling 数据污染。snapshot-based undo（prevSnapshot）保留原 connections 供 undo 恢复。
    nextSymbols = pruneDanglingConnections(nextSymbols, idSet);
    session.workingConfig = {
      ...session.workingConfig,
      symbols: nextSymbols,
    };
    setSessionSelection(session.selection.filter((id) => !idSet.has(id)));
    undoRedo.pushOperation('remove-symbol', prevSnapshot, session.workingConfig);
    syncWorkingCopy();
    notifySession();
  };

  /**
   * 应用一条 undo/redo diff 到 working copy + engine（不重新入栈）。
   *
   * plan 2026-08-08-0900-1 Phase 2 / P2 #17：applyDiff 失败可回滚——entry 经 peekUndoDiff/peekRedoDiff
   * 预读（不移动），仅 apply 成功后才 commitUndo/commitRedo 移动 entry。失败时还原 working copy +
   * 经 onError 派发 editor-internal-error（entry 保留在原栈，栈/working copy 保持一致）。
   */
  const applyUndoRedoDiff = (diff: ScadaConfigDiff, commit: () => void) => {
    const beforeWorking = cloneConfigSnapshot(session.workingConfig);
    try {
      session.workingConfig = undoRedo.applyDiff(session.workingConfig, diff);
      engine.applyDiff(diff, session.workingConfig);
      synced.config = cloneConfigSnapshot(session.workingConfig);
      commit();
      // plan 2026-08-08-1809-2 Phase 3 / P1-3：commit 后修剪 selection 到新 working config 仍存在的 id。
      // undo 一个 add（或 redo 一个 remove）后 selection 可能持有已不存在的 id → inspector/toolbox 在死 id
      // 上静默 no-op。用 collectAllSymbols（递归，前向兼容 plan {3} P1-4 嵌套 id）收集现存集，过滤死 id，
      // 经 setSessionSelection 统一同步 canonical + React mirror + 触发 onSelectionChange。
      const liveIds = new Set(collectAllSymbols(session.workingConfig.symbols).map((s) => s.id));
      const pruned = session.selection.filter((id) => liveIds.has(id));
      // plan 2026-08-08-1931-4 Phase 2 / P1-2b：长度门控移除——engine.applyDiff 中的 applyUpdate 收到
      // patch.children 时重建 group 子树，LeafNode 对象 identity 变化即使 selection id 集不变；旧长度门控
      // （pruned.length !== session.selection.length）跳过此分支 → editor.target dangle 在被销毁的旧节点。
      // 现无条件重解析 target。setSessionSelection 仍在长度变化时调用（保持既有 canonical / React mirror /
      // onSelectionChange 通知语义不变——死 id 修剪才需派发，长度不变时无新事件可派发）。
      if (pruned.length !== session.selection.length) {
        setSessionSelection(pruned);
      }
      // 无条件重解析 editor.target 到当前 live registry（与 syncWorkingCopy 成功路径 / 两 catch 对齐）。
      reconcileEditorTargets();
      notifySession();
    } catch (error) {
      // plan 2026-08-08-1910-2 Phase 2 / A6：回滚 working copy + 引擎场景到 apply 前态。
      // leafer 无事务，engine.applyDiff（remove→build→update→reorder）半途抛错时场景树已半变
      // （如 removed 已生效但 buildNode 抛错）。catch 仅回滚 working copy 不回滚引擎 → 画布半变；
      // 若 synced.config===beforeWorking（steady state），下轮 syncWorkingCopy diff 为空 → 引擎永不愈合，
      // 画布与 working copy/栈永久背离。
      // Decision（strategy a）：catch 中 `engine.build(beforeWorking)` 全量重建。leafer 无事务，全量重建
      // 是唯一可靠回滚（destroyRoot + registry.clear + rebuild 保证场景 === beforeWorking）；O(n) 但仅在
      // 错误路径（罕见），性能可接受。同步 synced.config=beforeWorking 闭合空 diff 背离。
      session.workingConfig = beforeWorking;
      engine.build(beforeWorking);
      synced.config = cloneConfigSnapshot(beforeWorking);
      // plan 2026-08-08-1931-4 Phase 2 / P1-3：catch 经 engine.build 全量重建后 LeafNode 对象 identity 全变；
      // editor.target 是强节点引用，不重解析会指向 rollback 前销毁的节点（dangle）。从 session.selection
      // 重解析到 rebuilt registry（与 success-path prune 同形——可能含死 id，reconcileEditorTargets 经
      // getSymbol 过滤 + 空则 clearEditorSelection）。
      reconcileEditorTargets();
      latest.current.onError?.('editor-internal-error', errorMessage(error));
    }
  };

  const undo = () => {
    if (editingBlockedInPreview()) return;
    if (undoRedo.isInTransaction) return;
    const diff = undoRedo.peekUndoDiff();
    if (diff) applyUndoRedoDiff(diff, () => undoRedo.commitUndo());
  };

  const redo = () => {
    if (editingBlockedInPreview()) return;
    if (undoRedo.isInTransaction) return;
    const diff = undoRedo.peekRedoDiff();
    if (diff) applyUndoRedoDiff(diff, () => undoRedo.commitRedo());
  };

  const groupSymbols = (nodeIds: string[]) => {
    if (editingBlockedInPreview() || undoRedo.isInTransaction) return;
    // design-undo-redo.md §4.3：group 结构 diff（removed=子图元 id / added=新 Group 节点含 children）。
    const prevSnapshot = cloneConfigSnapshot(session.workingConfig);
    const childSet = new Set(nodeIds);
    // plan 2026-08-08-1809-3 Phase 2 / P1-4：递归收集——旧实现仅 `.filter` 顶层 symbols，
    // 嵌套子图元不匹配 → children.length===0 → 静默 return（CV-group-mixed 丢项）。现用
    // collectAllSymbols（递归）收集选中节点（含嵌套），从原父（递归）解链后再 reparent 进新 group。
    // 仅收集选中节点本身，不展开其子树（选中 group 时 group 整体作为 child，不剥离其 children）。
    const selectedNodes = collectAllSymbols(session.workingConfig.symbols).filter((s) => childSet.has(s.id));
    if (selectedNodes.length === 0) return;
    // plan 2026-08-08-1809-3 Phase 2 / P1-4 备选兜底：消除「无声 no-op」。若 collectAllSymbols 返回
    // 空（死 id），改为派发 onError（invalid-node）使 host 可见，而非静默 return。已在上方 length 检查
    // 兜底——保持 return 但经 notifySession 路径不变（既有顶层 groupSymbols 同行为，零回归）。
    const detached = detachNodesRecursive(session.workingConfig.symbols, childSet);
    // plan 2026-08-09-1300-1 Phase 1 / 1931-P2-1：祖先+后代同选去重——当选集含 [G1, G2] 且 G2 ⊂ G1.children
    // 时，下方 `selectedNodes.map((c) => ({ ...c }))` 会把 G1（带 G2 子树）与 G2（独立）同时塞进
    // groupNode.children → G2 的 id 重复（collectAllSymbols 与序列化输出均含两份 G2，数据完整性破坏）。
    // 修复：构造 children 前剔除「是另一选中节点后代」的选中节点——后代保留在其选中祖先的子树内
    // （经 {...ancestor} 的 children 浅拷贝带入，不重复作为顶层 child）。仅剥顶层重复，不展开子树
    // （保留「选中 group 整体作为 child」语义）。parent 索引取自 detach 前的原始 working copy。
    const dedupedNodes = dedupAncestorDescendant(selectedNodes, childSet, session.workingConfig.symbols);
    // plan 2026-08-07-1835-1 Phase 2 / open P1-D：group id 用单调计数器 + 碰撞自增（替代 Date.now()），
    // 同毫秒连续 group 也不再碰撞。对齐 clipboard/connection id 站点纪律。
    const existingIds = new Set(collectAllSymbols(session.workingConfig.symbols).map((s) => s.id));
    let groupId: string;
    do {
      ctx.group.counter += 1;
      groupId = `scada-group-${ctx.group.counter}`;
    } while (existingIds.has(groupId));
    const groupNode: ScadaSymbolNode = {
      id: groupId,
      type: 'scada-group',
      x: 0,
      y: 0,
      children: dedupedNodes.map((c) => ({ ...c })),
    };
    session.workingConfig = { ...session.workingConfig, symbols: [...detached, groupNode] };
    setSessionSelection([groupId]);
    undoRedo.pushOperation('group', prevSnapshot, session.workingConfig);
    syncWorkingCopy();
    notifySession();
  };

  const ungroupSymbols = (groupId: string | string[]) => {
    // design-undo-redo.md §4.3：ungroup 结构 diff（removed=Group id / added=子图元提升顶层）。
    // plan 2026-08-08-1931-1 Phase 3 / P2-4：接受 string | string[]——单 id 透传既有语义；
    // 多 id 批量解组在单次 snapshot/push 内完成，使 N 元解组产 1 undo entry（一次 undo 全恢复）。
    const ids = Array.isArray(groupId) ? groupId : [groupId];
    if (ids.length === 0) return;
    if (editingBlockedInPreview() || undoRedo.isInTransaction) return;
    const prevSnapshot = cloneConfigSnapshot(session.workingConfig);
    let symbols = session.workingConfig.symbols;
    const allPromoted: string[] = [];
    let changed = false;
    for (const id of ids) {
      // plan 2026-08-08-1809-3 Phase 2 / P1-4：递归定位——findNodeInWorking 在 symbols（可能已被前一个
      // ungroup 修改）中递归校验 group 存在（保持「非 group / 无 children 时 no-op」语义不变），再用
      // ungroupRecursive 在任意深度拆解并把子图元提升进父 children（嵌套 group）或顶层（顶层 group）。
      const target = findNodeInWorking(symbols, id);
      if (!target || target.type !== 'scada-group' || !target.children) continue;
      allPromoted.push(...target.children.map((c) => c.id));
      symbols = ungroupRecursive(symbols, id);
      changed = true;
    }
    if (!changed) return;
    session.workingConfig = {
      ...session.workingConfig,
      symbols,
    };
    setSessionSelection(allPromoted);
    undoRedo.pushOperation('ungroup', prevSnapshot, session.workingConfig);
    syncWorkingCopy();
    notifySession();
  };

  const switchMode = (mode: 'edit' | 'preview') => {
    if (session.mode === mode) return;
    // P1-MA1.2-015: abort any in-flight transform transaction and connection drag
    // before mode switch so preview never commits a late diff and edit undo/redo is never wedged.
    undoRedo.abortTransaction();
    ctx.connectionDragActiveRef.current = false;
    session.mode = mode;
    engine.setMode(mode);
    // plan 522 / L5.5（design-renderer.md §13.2/§13.4）：preview 注入通道联动——
    // edit → 停模拟 + touched 场景还原（零残留）；preview → 模拟源声明开启时自动启动。
    // previewData 由 use-editor-engine 回填（与 ctx.save / ctx.writeConnection 同模式）。
    ctx.previewData?.onModeChange(mode);
    latest.current.onModeChange?.(mode);
    notifySession();
  };

  const setSelection = (nodeIds: string[]) => {
    setSessionSelection(nodeIds);
    const nodes = nodeIds
      .map((id) => engine.getSymbol(id)?.node)
      .filter((n): n is NonNullable<typeof n> => n !== undefined);
    engine.setEditorTargets(nodes);
    notifySession();
  };

  const clearSelection = () => {
    setSessionSelection([]);
    engine.clearEditorSelection();
    notifySession();
  };

  const save = (): string => {
    // commit baseline 到 working copy 当前态（manual 提交后 baseline = 当前 working copy）。
    // plan HCA11 P2-1（扩展 P2 #4）：committedBaseline 经 cloneConfigSnapshot 深克隆（含 custom 深克隆），
    // 与 createScadaEditorSession/resetSession 的 cloneConfig 同 R5 Layer 2 隔离纪律——避免浅 `{...n}`
    // 共享 custom/children ref 致 working in-place 改动串改 baseline。
    session.committedBaseline = cloneConfigSnapshot(session.workingConfig);
    const serialized = serializeScadaConfig(session.workingConfig);
    // plan 2026-08-07-1835-2 Phase 2 / multi P1-04：dispatch scada-editor:save → host onSave 收到 serializedConfig
    // （此前 save 仅 mutate state、0 dispatch 站点；onSave schema 事件声明但永不触发）。
    latest.current.onSave?.(serialized);
    return serialized;
  };

  const load = (input: string | ScadaConfig) => {
    try {
      const config = parseScadaConfig(input);
      const result = validateScadaConfig(config);
      if (!result.ok) {
        latest.current.onError?.('invalid-config', result.errors.join('; '));
        return;
      }
      // plan 2026-08-08-1809-2 Phase 2 / P1-1：全量 config 替换前中止 adapter 事务态。事务的 prevAtOpStart
      // 指向 pre-load working copy，load 后已无意义；若不中止，拖拽途中被 programmatic load 打断时，
      // pointerup 的 commitTransaction 会算 diff(OLD prevAtOpStart, NEW post-load) 巨型 diff 推入空栈，
      // 使 undo 还原到错误的 pre-load config。在 resetSession 之前调用（resetSession 清栈但不清事务态）。
      undoRedo.abortTransaction();
      resetSession(session, config);
      // resetSession 清空了 selection（canonical），同步 React mirror（multi P1-07 load 路径）。
      latest.current.onSelectionChange?.([]);
      synced.config = cloneConfigSnapshot(session.workingConfig);
      engine.build(session.workingConfig);
      // plan 2026-08-07-1835-2 Phase 2 / multi P1-08：build 后校正 engine.mode → session.mode
      // （engine.build 用 engine.mode 决定 editable 注入；resetSession 不改 session.mode，故重建后需重新同步）。
      if (engine.currentMode !== session.mode) {
        engine.setMode(session.mode);
      }
      // plan 2026-08-07-1835-2 Phase 2 / multi P1-04：dispatch scada-editor:load → host onLoad 收到 parsed config
      // （此前 load 仅 mutate state、0 dispatch 站点；onLoad schema 事件声明但永不触发）。
      latest.current.onLoad?.(config);
      notifySession();
    } catch (error) {
      latest.current.onError?.('invalid-config', errorMessage(error));
    }
  };

  return {
    updateWorkingNode,
    writeConnection,
    addWorkingSymbol,
    nudgeWorkingSymbols,
    removeWorkingSymbol,
    undo,
    redo,
    groupSymbols,
    ungroupSymbols,
    switchMode,
    setSelection,
    clearSelection,
    save,
    load,
  };
}

export type { EditorOperationKind };

/**
 * 解析节点 id 到与现有集不碰撞的唯一值（plan 2026-08-08-1809-2 Phase 1 / F3）。
 *
 * - 不碰撞 → 原样返回（同一 node ref，零分配）。
 * - 碰撞 → 按 `${base}-${n}` 碰撞自增（解析尾随数字，无则从 1 起），与 groupSymbols 的
 *   `do { counter += 1 } while (existingIds.has(...))` 同形。
 */
function resolveUniqueNodeId(node: ScadaSymbolNode, existingIds: Set<string>): ScadaSymbolNode {
  if (!existingIds.has(node.id)) return node;
  const match = /^(.*)-(\d+)$/.exec(node.id);
  const base = match ? match[1] : node.id;
  let n = match ? parseInt(match[2], 10) : 1;
  let candidate: string;
  do {
    n += 1;
    candidate = `${base}-${n}`;
  } while (existingIds.has(candidate));
  return { ...node, id: candidate };
}

/**
 * 递归解链一组 id 的节点（plan 2026-08-08-1809-3 Phase 2 / P1-4 groupSymbols 消费；
 * plan 2026-08-08-1931-1 Phase 3 / P2-4 removeWorkingSymbol 批量路径消费）。
 *
 * 对一组 id 批量解链（一次选中多项）。group 节点经 `{...node, children: ...}` 重建；
 * 被解链的 group 若 children 全空仍保留（用户可能后续重填；空 group 不在 ungroupSymbols 的 scope）。
 */
function detachNodesRecursive(symbols: ScadaSymbolNode[], idsToRemove: Set<string>): ScadaSymbolNode[] {
  const out: ScadaSymbolNode[] = [];
  for (const node of symbols) {
    if (idsToRemove.has(node.id)) continue;
    if (node.children) {
      out.push({ ...node, children: detachNodesRecursive(node.children, idsToRemove) });
    } else {
      out.push(node);
    }
  }
  return out;
}

/**
 * 递归拆解 group 并把子图元提升进父级 children 槽位（plan 2026-08-08-1809-3 Phase 2 / P1-4）。
 *
 * 命中 groupId 且为 scada-group 含 children 时：把 children 提升到当前层级（顶层 → 顶层；
 * group.children → 该 group 的 children）。非 group / 无 children 的同 id 节点（malformed）自然
 * 落入通用 push 路径保留原样（与旧 ungroupSymbols 的「非 group → no-op」语义一致，defensive）。
 * group 节点经 `{...node, children: ...}` 重建以保持上层 immutability 纪律。
 */
function ungroupRecursive(symbols: ScadaSymbolNode[], groupId: string): ScadaSymbolNode[] {
  const out: ScadaSymbolNode[] = [];
  for (const node of symbols) {
    if (node.id === groupId && node.type === 'scada-group' && Array.isArray(node.children)) {
      for (const child of node.children) out.push({ ...child });
      continue;
    }
    if (node.children) {
      out.push({ ...node, children: ungroupRecursive(node.children, groupId) });
    } else {
      out.push(node);
    }
  }
  return out;
}

/**
 * 剔除选集中「是另一选中节点后代」的节点（plan 2026-08-09-1300-1 Phase 1 / 1931-P2-1）。
 *
 * 当选集同时含祖先与后代（如 [G1, G2] 且 G2 ⊂ G1.children）时，`{...ancestor}` 浅克隆会把
 * 后代保留在祖先子树内；若后代又作为顶层 child 进 groupNode.children，则其 id 重复
 * （collectAllSymbols / 序列化输出均含两份）。本函数从原始树构建 parent→id 索引，对每个选中
 * 节点向上遍历祖先链，若任一祖先也在选集中则剔除该节点（保留在其选中祖先的子树内）。
 *
 * 不展开子树——保留「选中 group 整体作为 child」语义。无重叠选集（兄弟节点 / 无嵌套关系）
 * 经 parent 链遍历不命中任一选中祖先，原样返回（零回归）。
 */
function dedupAncestorDescendant(
  selectedNodes: ScadaSymbolNode[],
  selectedIds: Set<string>,
  rootSymbols: ScadaSymbolNode[],
): ScadaSymbolNode[] {
  const parentOf = new Map<string, string | undefined>();
  const buildParentIndex = (nodes: ScadaSymbolNode[], parentId: string | undefined): void => {
    for (const node of nodes) {
      parentOf.set(node.id, parentId);
      if (node.children) buildParentIndex(node.children, node.id);
    }
  };
  buildParentIndex(rootSymbols, undefined);
  return selectedNodes.filter((node) => {
    let ancestor = parentOf.get(node.id);
    while (ancestor !== undefined) {
      if (selectedIds.has(ancestor)) return false;
      ancestor = parentOf.get(ancestor);
    }
    return true;
  });
}
