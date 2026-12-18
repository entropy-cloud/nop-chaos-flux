import React from 'react';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs.js';

describe('Tabs', () => {
  it('renders vertical tabs with orientation-aware list and trigger classes', () => {
    const markup = renderToStaticMarkup(
      <Tabs orientation="vertical" value="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">Body</TabsContent>
      </Tabs>,
    );

    expect(markup).toContain('data-orientation="vertical"');
    expect(markup).toContain('nop-ui-tabs-list');
    expect(markup).toContain('nop-ui-tabs-trigger');
    // M1-WI8: orientation-aware skin lives in the components carrier.
    const css = readFileSync('src/styles/components.css', 'utf8');
    expect(css).toMatch(/\.nop-ui-tabs-list \{[^}]*group-data-\[orientation=vertical\]\/tabs:flex-col/);
    expect(css).toMatch(/\.nop-ui-tabs-trigger \{[^}]*group-data-\[orientation=vertical\]\/tabs:w-full/);
    expect(css).toMatch(/\.nop-ui-tabs-trigger \{[^}]*group-data-\[orientation=vertical\]\/tabs:justify-start/);
  });
});
