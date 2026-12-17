import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

type TailwindThemeExtension = NonNullable<NonNullable<Config['theme']>['extend']>;
type HostTailwindThemeExtension = Record<string, unknown>;

// M1-WI4: the 39 canonical semantic color keys are owned by
// packages/theme-tokens/src/styles.css (`@theme static inline`). Keep this list in
// sync with that mapping; the theme-tokens contract test compares both sides.
export const RESERVED_SEMANTIC_COLOR_KEYS = [
  'accent',
  'accent-foreground',
  'background',
  'border',
  'card',
  'card-foreground',
  'danger',
  'danger-foreground',
  'destructive',
  'destructive-foreground',
  'foreground',
  'info',
  'info-foreground',
  'input',
  'muted',
  'muted-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'ring',
  'secondary',
  'secondary-foreground',
  'secondary-surface',
  'secondary-surface-hover',
  'sidebar',
  'sidebar-accent',
  'sidebar-accent-foreground',
  'sidebar-border',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-ring',
  'success',
  'success-bg',
  'success-foreground',
  'warning',
  'warning-bg',
  'warning-foreground',
] as const;

const baseThemeExtension: TailwindThemeExtension = {
  backgroundColor: {
    surface: 'var(--surface-primary)',
    'surface-secondary': 'var(--surface-secondary)',
    'surface-ghost': 'var(--surface-ghost)',
    'surface-highlight': 'var(--surface-highlight)',
    'surface-hover': 'var(--surface-hover)',
    'surface-overlay': 'var(--surface-overlay)',
  },
  borderRadius: {
    sm: 'calc(var(--radius) - 4px)',
    md: 'calc(var(--radius) - 2px)',
    lg: 'var(--radius)',
    xl: 'calc(var(--radius) + 4px)',
  },
  boxShadow: {
    xs: 'var(--shadow-xs)',
    sm: 'var(--shadow-sm)',
    md: 'var(--shadow-md)',
    lg: 'var(--shadow-lg)',
    xl: 'var(--shadow-xl)',
    primary: 'var(--shadow-primary-sm)',
    'primary-md': 'var(--shadow-primary-md)',
  },
  fontFamily: {
    sans: ['Inter', 'Noto Sans SC', 'sans-serif'],
  },
  animation: {
    'caret-blink': 'caretBlink 1s steps(2, start) infinite',
    'fade-in-up': 'fadeInUp 0.4s ease forwards',
    float: 'float 22s ease-in-out infinite',
  },
  keyframes: {
    caretBlink: {
      '0%, 49%': { opacity: '1' },
      '50%, 100%': { opacity: '0' },
    },
    fadeInUp: {
      from: { opacity: '0', transform: 'translateY(10px)' },
      to: { opacity: '1', transform: 'translateY(0)' },
    },
    float: {
      '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
      '50%': { transform: 'translate3d(16px, -18px, 0)' },
    },
  },
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cloneValue);
  if (isPlainObject(value)) {
    const copy: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) copy[key] = cloneValue(nested);
    return copy;
  }
  return value;
}

function assertNoReservedColorKeys(
  extension: Record<string, unknown>,
  reservedColorKeys: readonly string[],
): void {
  const colors = extension.colors;
  if (!isPlainObject(colors) || reservedColorKeys.length === 0) return;
  const reserved = new Set(reservedColorKeys);
  for (const key of Object.keys(colors)) {
    if (reserved.has(key)) {
      throw new Error(
        `Theme extension conflict at colors.${key}: "${key}" is a reserved semantic color key owned by @nop-chaos/theme-tokens`,
      );
    }
  }
}

function mergeObjects(
  base: Record<string, unknown>,
  extension: Record<string, unknown>,
  path: readonly string[],
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(base)) merged[key] = cloneValue(value);

  for (const [key, value] of Object.entries(extension)) {
    const nextPath = [...path, key];
    if (!Object.prototype.hasOwnProperty.call(base, key)) {
      merged[key] = cloneValue(value);
      continue;
    }
    const baseValue = base[key];
    if (isPlainObject(baseValue) && isPlainObject(value)) {
      merged[key] = mergeObjects(baseValue, value, nextPath);
      continue;
    }
    throw new Error(
      `Theme extension conflict at ${nextPath.join('.')}: base value already exists; extensions may only add new keys`,
    );
  }
  return merged;
}

export interface DeepAdditiveMergeOptions {
  reservedColorKeys?: readonly string[];
}

export function deepAdditiveMerge<T extends Record<string, unknown>>(
  base: T,
  extension?: Record<string, unknown>,
  options: DeepAdditiveMergeOptions = {},
): T {
  if (!extension) return cloneValue(base) as T;
  assertNoReservedColorKeys(extension, options.reservedColorKeys ?? []);
  return mergeObjects(base, extension, []) as T;
}

export function createNopTailwindPreset(extension?: HostTailwindThemeExtension): Partial<Config> {
  return {
    // Single dark trigger for the whole repo: the data-mode attribute set by
    // theme-tokens consumers (plan 471 V1-F2). The former ['.dark'] class
    // trigger was never activated by any host code path.
    darkMode: ['selector', '[data-mode="dark"]'],
    theme: {
      extend: deepAdditiveMerge(baseThemeExtension, extension, {
        reservedColorKeys: RESERVED_SEMANTIC_COLOR_KEYS,
      }),
    },
    plugins: [animate],
  };
}

export const nopTailwindPreset: Partial<Config> = createNopTailwindPreset();
