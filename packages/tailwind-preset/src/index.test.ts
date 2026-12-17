import { describe, expect, it } from 'vitest';
import {
  RESERVED_SEMANTIC_COLOR_KEYS,
  createNopTailwindPreset,
  deepAdditiveMerge,
  nopTailwindPreset,
} from './index';

describe('nopTailwindPreset', () => {
  it('defines the repo dark mode baseline (data-mode attribute as the single trigger, plan 471 V1-F2)', () => {
    expect(nopTailwindPreset.darkMode).toEqual(['selector', '[data-mode="dark"]']);
  });

  it('owns no semantic colors (theme-tokens canonical @theme inline is the only color mapping source)', () => {
    const extend = nopTailwindPreset.theme?.extend as Record<string, unknown> | undefined;
    expect(extend?.colors).toBeUndefined();
    expect(extend?.backgroundColor).toMatchObject({
      surface: 'var(--surface-primary)',
      'surface-secondary': 'var(--surface-secondary)',
      'surface-ghost': 'var(--surface-ghost)',
      'surface-highlight': 'var(--surface-highlight)',
      'surface-hover': 'var(--surface-hover)',
      'surface-overlay': 'var(--surface-overlay)',
    });
  });

  it('exports the 39 reserved semantic color keys', () => {
    expect(RESERVED_SEMANTIC_COLOR_KEYS).toHaveLength(39);
    expect(new Set(RESERVED_SEMANTIC_COLOR_KEYS).size).toBe(39);
    expect(RESERVED_SEMANTIC_COLOR_KEYS).toContain('danger');
    expect(RESERVED_SEMANTIC_COLOR_KEYS).toContain('secondary');
    expect(RESERVED_SEMANTIC_COLOR_KEYS).toContain('sidebar-foreground');
    expect(RESERVED_SEMANTIC_COLOR_KEYS).not.toContain('host');
  });

  it('exports key radius, shadow and typography mappings', () => {
    expect(nopTailwindPreset.theme?.extend?.borderRadius).toEqual({
      sm: 'calc(var(--radius) - 4px)',
      md: 'calc(var(--radius) - 2px)',
      lg: 'var(--radius)',
      xl: 'calc(var(--radius) + 4px)',
    });
    expect(nopTailwindPreset.theme?.extend?.boxShadow).toMatchObject({
      xs: 'var(--shadow-xs)',
      sm: 'var(--shadow-sm)',
      md: 'var(--shadow-md)',
      lg: 'var(--shadow-lg)',
      xl: 'var(--shadow-xl)',
      primary: 'var(--shadow-primary-sm)',
      'primary-md': 'var(--shadow-primary-md)',
    });
    expect(nopTailwindPreset.theme?.extend?.fontFamily).toEqual({
      sans: ['Inter', 'Noto Sans SC', 'sans-serif'],
    });
  });

  it('registers expected animation extensions and plugin', () => {
    expect(nopTailwindPreset.theme?.extend?.animation).toMatchObject({
      'caret-blink': 'caretBlink 1s steps(2, start) infinite',
      'fade-in-up': 'fadeInUp 0.4s ease forwards',
      float: 'float 22s ease-in-out infinite',
    });
    expect(nopTailwindPreset.plugins).toHaveLength(1);
    expect(nopTailwindPreset.plugins?.[0]).toBeTruthy();
  });

  it('deep-adds host tailwind extensions through the factory entrypoint', () => {
    const preset = createNopTailwindPreset({
      colors: {
        host: {
          primary: {
            DEFAULT: 'var(--host-primary)',
            foreground: 'hsl(var(--host-primary-foreground))',
          },
        },
      },
      backgroundColor: {
        'surface-brand': 'var(--surface-brand)',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'monospace'],
      },
    });

    expect(preset.theme?.extend).toMatchObject({
      colors: {
        host: {
          primary: {
            DEFAULT: 'var(--host-primary)',
            foreground: 'hsl(var(--host-primary-foreground))',
          },
        },
      },
      backgroundColor: {
        surface: 'var(--surface-primary)',
        'surface-hover': 'var(--surface-hover)',
        'surface-brand': 'var(--surface-brand)',
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans SC', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    });
  });

  it('keeps explicit host/page full-color mappings verbatim (no hsl() wrapping)', () => {
    const preset = createNopTailwindPreset({
      colors: {
        host: { accent: 'var(--host-accent)' },
        page: { 'page-accent': 'var(--page-accent)' },
      },
    });

    expect(preset.theme?.extend?.colors).toEqual({
      host: { accent: 'var(--host-accent)' },
      page: { 'page-accent': 'var(--page-accent)' },
    });
  });

  it('rejects every extension that overrides an existing base leaf with a path-bearing error', () => {
    expect(() =>
      createNopTailwindPreset({ backgroundColor: { surface: 'var(--other-surface)' } }),
    ).toThrow(/backgroundColor\.surface/);
    expect(() => createNopTailwindPreset({ boxShadow: { sm: 'None' } })).toThrow(/boxShadow\.sm/);
    expect(() => createNopTailwindPreset({ fontFamily: { sans: ['Other'] } })).toThrow(
      /fontFamily\.sans/,
    );
    expect(() => createNopTailwindPreset({ borderRadius: { md: '0px' } })).toThrow(
      /borderRadius\.md/,
    );
  });

  it('rejects arrays and primitives only when they replace an existing key', () => {
    expect(() => createNopTailwindPreset({ animation: { float: 'none' } })).toThrow(
      /animation\.float/,
    );
    expect(() =>
      createNopTailwindPreset({ backgroundColor: { surface: ['var(--surface-primary)'] } }),
    ).toThrow(/backgroundColor\.surface/);
  });

  it('rejects reserved semantic color keys at the top level even though base colors were removed', () => {
    for (const key of RESERVED_SEMANTIC_COLOR_KEYS) {
      expect(() => createNopTailwindPreset({ colors: { [key]: 'hsl(var(--other))' } })).toThrow(
        new RegExp(`colors\\.${key}\\b`),
      );
    }
    expect(() =>
      createNopTailwindPreset({
        colors: { warning: { DEFAULT: 'hsl(var(--warning))', foreground: 'white' } },
      }),
    ).toThrow(/colors\.warning.*reserved semantic color key/);
  });

  it('rejects any path under a reserved semantic color key', () => {
    expect(() =>
      createNopTailwindPreset({ colors: { sidebar: { foreground: 'var(--sidebar-foreground)' } } }),
    ).toThrow(/colors\.sidebar.*reserved semantic color key/);
    expect(() =>
      createNopTailwindPreset({
        colors: { primary: { foreground: 'hsl(var(--primary-foreground))' } },
      }),
    ).toThrow(/colors\.primary.*reserved semantic color key/);
  });

  it('allows new namespaces nested under colors, including host.primary and host.primary.foreground', () => {
    const preset = createNopTailwindPreset({
      colors: {
        host: {
          primary: {
            DEFAULT: 'var(--host-primary)',
            foreground: 'hsl(var(--host-primary-foreground))',
          },
        },
      },
    });

    const colors = preset.theme?.extend?.colors as Record<string, unknown>;
    expect(colors).toEqual({
      host: {
        primary: {
          DEFAULT: 'var(--host-primary)',
          foreground: 'hsl(var(--host-primary-foreground))',
        },
      },
    });
  });

  it('deepAdditiveMerge is pure: it does not mutate base, extension or the exported preset', () => {
    const base = {
      backgroundColor: { surface: 'var(--surface-primary)' },
      fontFamily: { sans: ['Inter'] },
    };
    const extension = {
      backgroundColor: { 'surface-brand': 'var(--surface-brand)' },
      colors: { host: { accent: 'var(--host-accent)' } },
    };
    const merged = deepAdditiveMerge(base, extension, {
      reservedColorKeys: RESERVED_SEMANTIC_COLOR_KEYS,
    });

    expect(merged).toEqual({
      backgroundColor: {
        surface: 'var(--surface-primary)',
        'surface-brand': 'var(--surface-brand)',
      },
      fontFamily: { sans: ['Inter'] },
      colors: { host: { accent: 'var(--host-accent)' } },
    });
    expect(base).toEqual({
      backgroundColor: { surface: 'var(--surface-primary)' },
      fontFamily: { sans: ['Inter'] },
    });
    expect(extension).toEqual({
      backgroundColor: { 'surface-brand': 'var(--surface-brand)' },
      colors: { host: { accent: 'var(--host-accent)' } },
    });

    expect(() => deepAdditiveMerge(base, { fontFamily: { sans: ['Other'] } })).toThrow(
      /fontFamily\.sans/,
    );
    expect(() =>
      deepAdditiveMerge(
        base,
        { colors: { primary: 'red' } },
        {
          reservedColorKeys: RESERVED_SEMANTIC_COLOR_KEYS,
        },
      ),
    ).toThrow(/colors\.primary/);

    const before = structuredClone(nopTailwindPreset.theme?.extend);
    createNopTailwindPreset({ colors: { host: { accent: 'var(--host-accent)' } } });
    expect(nopTailwindPreset.theme?.extend).toEqual(before);
    expect((nopTailwindPreset.theme?.extend as Record<string, unknown>).colors).toBeUndefined();

    expect(() => deepAdditiveMerge(base, { backgroundColor: { surface: 'var(--other)' } })).toThrow(
      /backgroundColor\.surface/,
    );
  });

  it('returns a detached clone when no extension is supplied', () => {
    const base = { backgroundColor: { surface: 'var(--surface-primary)' } };
    const merged = deepAdditiveMerge(base);
    (merged.backgroundColor as Record<string, string>).surface = 'changed';
    expect(base.backgroundColor.surface).toBe('var(--surface-primary)');
  });
});
