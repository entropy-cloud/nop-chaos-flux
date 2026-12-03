import { escapePointer, walk } from './compiler-inputs.mjs';
import { equal, isObject, own, sha, stable } from './io.mjs';

const rule = 'kanban-ownership-fields';
const fields = { kanbanOwnership: 'boardOwnership', kanbanStatePath: 'boardStatePath' };

export function kanbanPreview(asset) {
  const schema = structuredClone(asset.schema);
  const compiledKanban = new Map(
    asset.nodes.filter((node) => node.type === 'kanban').map((node) => [node.position, node]),
  );
  const operations = [];
  const refused = [];
  walk(schema, (node, pointer) => {
    if (!isObject(node) || node.type !== 'kanban') return;
    const compiled = compiledKanban.get(pointer);
    if (!compiled) return;
    for (const [from, to] of Object.entries(fields)) {
      if (!own(node, from) || compiled.slots.includes(from) || !compiled.slots.includes(to))
        continue;
      const source = `${pointer}/${escapePointer(from)}`;
      const target = `${pointer}/${escapePointer(to)}`;
      if (own(node, to) && !equal(node[to], node[from])) {
        refused.push({ source, target, reason: 'different values on old and new keys' });
      } else if (typeof node[from] !== 'string' || /\$\{|^=/.test(node[from])) {
        refused.push({ source, target, reason: 'not a static string literal' });
      } else if (own(node, to)) {
        operations.push({ op: 'remove', path: source });
        delete node[from];
      } else {
        operations.push({ op: 'move', from: source, path: target });
        node[to] = node[from];
        delete node[from];
      }
    }
  });
  return {
    rule,
    asset: asset.id,
    input: sha(stable(asset.schema)),
    operations: refused.length ? [] : operations,
    refused,
    output: refused.length || operations.length === 0 ? null : sha(stable(schema)),
  };
}
