/**
 * Theme colours for non-CSS consumers (ECharts, canvas). Reads the CSS variables in src/index.css so
 * charts follow the same theme as Tailwind classes; falls back to the default palette when unavailable.
 */
export type ThemeToken =
  | 'foreground'
  | 'muted-foreground'
  | 'subtle-foreground'
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'border'
  | 'border-strong'
  | 'sidebar-deep'
  | 'chart-info'
  | 'chart-warning'
  | 'chart-success';

const FALLBACK: Record<ThemeToken, string> = {
  foreground: '9 9 11',
  'muted-foreground': '82 82 91',
  'subtle-foreground': '113 113 122',
  primary: '233 41 45',
  secondary: '67 56 202',
  accent: '236 238 242',
  border: '228 228 231',
  'border-strong': '212 212 216',
  'sidebar-deep': '36 32 33',
  'chart-info': '37 99 235',
  'chart-warning': '217 119 6',
  'chart-success': '16 185 129',
};

export function themeColor(token: ThemeToken): string {
  const fromCss =
    typeof window === 'undefined'
      ? ''
      : getComputedStyle(document.documentElement).getPropertyValue(`--${token}`).trim();
  const channels = fromCss || FALLBACK[token];
  return `rgb(${channels.split(/\s+/).join(', ')})`;
}
