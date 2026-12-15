import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// K-D4：拖拽源必须是占位空槽（保留尺寸、内容隐藏、虚线轮廓），
// 而不是仅 opacity/scale。jsdom 不计算布局，此处在规则文本层锁定契约；
// 真机视觉由 e2e 复核。
const css = readFileSync(join(import.meta.dirname, 'kanban.css'), 'utf8');

function ruleFor(selector: string): string {
  const index = css.indexOf(selector);
  expect(index).toBeGreaterThanOrEqual(0);
  const end = css.indexOf('}', index);
  return css.slice(index, end + 1);
}

describe('kanban drag placeholder CSS (K-D4)', () => {
  it('keeps the source card box as a dashed placeholder slot', () => {
    const rule = ruleFor(".nop-kanban-card[data-dragging='true'] {");
    expect(rule).toContain('outline: 2px dashed');
    expect(rule).not.toContain('scale(');
  });

  it('hides the placeholder content but preserves its size', () => {
    const rule = ruleFor(".nop-kanban-card[data-dragging='true'] > * {");
    expect(rule).toContain('visibility: hidden');
  });

  it('keeps the placeholder slot with striped texture (stripe background present)', () => {
    const rule = ruleFor(".nop-kanban-card[data-dragging='true'] {");
    expect(rule).toContain('repeating-linear-gradient');
    expect(rule).toContain('background-color');
  });

  it('keeps a 3px pill drop indicator line with soft halo', () => {
    const rule = ruleFor('.nop-kanban-drop-indicator {');
    expect(rule).toContain('height: 3px');
    expect(rule).toContain('border-radius: 9999px');
    expect(rule).toContain('box-shadow');
  });
});
