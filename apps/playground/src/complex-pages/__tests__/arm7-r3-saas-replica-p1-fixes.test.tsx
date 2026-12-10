import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { createShowcaseEnv } from '../shared/showcase-env';
import { SchemaPage } from '../schema-page';

afterEach(() => cleanup());

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaDir = path.resolve(here, '../page-schemas');
const srcDir = path.resolve(here, '../..');
const readSchema = (name: string) =>
  JSON.parse(readFileSync(path.join(schemaDir, `${name}.json`), 'utf8')) as Record<string, unknown>;
const readCss = (rel: string) => readFileSync(path.join(srcDir, rel), 'utf8');

const findAll = (node: unknown, testid: string): Array<Record<string, unknown>> => {
  const hits: Array<Record<string, unknown>> = [];
  const walk = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (value && typeof value === 'object') {
      const obj = value as Record<string, unknown>;
      if (obj.testid === testid) hits.push(obj);
      Object.values(obj).forEach(walk);
    }
  };
  walk(node);
  return hits;
};

/**
 * arm7 R3 — SaaS 复刻页 6 项 P1 修复的回归门。
 *
 * 布局/几何修复无法在 jsdom 里测像素，因此门分两层：
 * 1. schema 层：降级标记类与滚动链标记类真实存在于页面 JSON（经渲染器输出可验）；
 * 2. css 层：对应降级规则（媒体查询 / 容器查询 / 令牌收敛）存在于 replica css。
 * 几何红绿证据由 dev server 浏览器探针提供（见 docs/logs 当日条目）。
 */
describe('arm7 R3 — linear 窄视口降级标记（P1-MA3.2a-001/005）', () => {
  it('linear-detail carries adaptive stack/side/columns/props markers', () => {
    const schema = readSchema('linear-detail');
    expect(String(schema.className)).toContain('ln-root');
    expect(findAll(schema, 'linear-detail-main')[0]?.className).toContain('ln-adaptive-main');
    expect(findAll(schema, 'linear-detail-sidebar')[0]?.className).toContain('ln-adaptive-side');
    expect(findAll(schema, 'linear-detail-columns')[0]?.className).toContain('ln-adaptive-columns');
    expect(findAll(schema, 'linear-detail-props')[0]?.className).toContain('ln-adaptive-props');
  });

  it.each(['linear-projects', 'linear-inbox', 'linear-board', 'linear-issues', 'linear-settings'])(
    '%s carries adaptive main/side markers (类别清扫)',
    (page) => {
      const schema = readSchema(page);
      const main = findAll(schema, `${page}-main`)[0] ?? findAll(schema, `${page}-main`)[0];
      expect(main?.className).toContain('ln-adaptive-main');
      const side =
        findAll(schema, `${page}-sidebar`)[0] ?? findAll(schema, `${page}-subnav`)[0];
      expect(side?.className).toContain('ln-adaptive-side');
    },
  );

  it('linear-replica.css degrades fixed columns and tabs under 900px viewports', () => {
    const css = readCss('linear-replica/linear-replica.css');
    expect(css).toMatch(/@media \(max-width: 899px\)/);
    expect(css).toMatch(/\.ln-root \.ln-adaptive-main > \[data-slot='container-body'\]/);
    expect(css).toMatch(/\.ln-root \.ln-adaptive-side,\s*\n\s*\.ln-root \.ln-adaptive-props/);
    // P1-MA3.2a-005: tabs wrap + touch target height
    expect(css).toMatch(/\.ln-root \[data-slot='tabs-list'\]\s*{[^}]*flex-wrap: wrap/);
    expect(css).toMatch(/\.ln-root \[data-slot='tabs-trigger'\]\s*{[^}]*min-height: 32px/);
  });
});

describe('arm7 R3 — cal-confirm 白卡承载（P1-MA3.2a-002/003）', () => {
  it('custom question fields and submit actions stay inside the form container', () => {
    const schema = readSchema('cal-confirm');
    const form = findAll(schema, 'cal-confirm-form')[0];
    expect(form).toBeDefined();
    // 必填自定义问题（radio-group）与渠道（checkbox-group）必须是 form 的直接字段
    const bodyTestids = JSON.stringify(form?.body);
    expect(bodyTestids).toContain('cal-confirm-q-radio');
    expect(bodyTestids).toContain('cal-confirm-q-checkbox');
    // 提交按钮经 actions 挂在 form 上（submitForm），而非游离在卡外
    const actions = JSON.stringify(form?.actions);
    expect(actions).toContain('cal-confirm-submit');
    expect(actions).toContain('submitForm');
  });

  it('cal-root grows with content and stacks columns under 700px container', () => {
    const css = readCss('cal-replica/cal-replica.css');
    expect(css).toMatch(/\.nop-card \.nop-page\.cal-root\s*{[^}]*flex: 0 0 auto;[^}]*min-height: 100%/);
    expect(css).toMatch(/@container \(max-width: 700px\)[\s\S]*cal-confirm-columns/);
    expect(css).toMatch(/@container \(max-width: 700px\)[\s\S]*cal-confirm-summary/);
  });
});

describe('arm7 R3 — sundial-analytics 滚动链（P1-MA3.2a-004）', () => {
  it('schema page root carries sd-root-scroll', () => {
    const schema = readSchema('sundial-analytics');
    expect(String(schema.className)).toContain('sd-root-scroll');
  });

  it('sd-root-scroll is a bounded scroll container', () => {
    const css = readCss('sundial-replica/sundial-replica.css');
    expect(css).toMatch(/\.sd-root\.sd-root-scroll\s*{[^}]*min-height: 0;[^}]*overflow-y: auto;/);
  });

  it('runtime renders the analytics page root with the scroll marker', async () => {
    const { env } = createShowcaseEnv();
    render(<SchemaPage pageId="sundial-analytics" env={env} />);
    await waitFor(() => {
      const root = document.querySelector('[data-testid="sundial-analytics-page"]');
      expect(root).toBeTruthy();
      expect(root?.className).toContain('sd-root-scroll');
    });
  });
});

describe('arm7 R3 — antdpro 表格行主题热切（P1-MA3.2b-001）', () => {
  it('adp table rows do not transition text color (token value lands immediately)', () => {
    const css = readCss('antdpro-replica/antdpro-replica.css');
    expect(css).toMatch(
      /\.adp-root \.nop-table tbody tr,\s*\n\s*\.adp-root \.nop-table tbody td\s*{[^}]*transition-property: background-color, border-color;/,
    );
  });
});
