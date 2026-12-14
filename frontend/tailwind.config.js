/** Theme colours resolve to the CSS variables in src/index.css (shadcn/ui convention). */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      screens: {
        '3xl': '1920px',
        '4xl': '2560px',
      },
      fontSize: {
        // Fluid between 375px and 1440px viewport, then held (see docs/DESIGN_SYSTEM.md).
        'fluid-label': ['clamp(0.75rem, 0.728rem + 0.094vw, 0.8125rem)', { lineHeight: '1.4' }],
        'fluid-body': ['clamp(0.875rem, 0.831rem + 0.188vw, 1rem)', { lineHeight: '1.5' }],
        'fluid-h1': ['clamp(2rem, 1.736rem + 1.127vw, 2.75rem)', { lineHeight: '1.15' }],
        'fluid-display': ['clamp(2.5rem, 2.148rem + 1.502vw, 3.5rem)', { lineHeight: '1.1' }],
      },
      maxWidth: {
        page: '96rem',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        background: token('background'),
        foreground: token('foreground'),
        card: { DEFAULT: token('card'), foreground: token('card-foreground') },
        popover: { DEFAULT: token('popover'), foreground: token('popover-foreground') },
        primary: {
          DEFAULT: token('primary'),
          hover: token('primary-hover'),
          strong: token('primary-strong'),
          foreground: token('primary-foreground'),
        },
        secondary: {
          DEFAULT: token('secondary'),
          hover: token('secondary-hover'),
          foreground: token('secondary-foreground'),
        },
        muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
        subtle: { foreground: token('subtle-foreground') },
        placeholder: token('placeholder'),
        accent: { DEFAULT: token('accent'), foreground: token('accent-foreground') },
        border: { DEFAULT: token('border'), strong: token('border-strong') },
        divider: token('divider'),
        'row-hover': token('row-hover'),
        input: token('input'),
        ring: token('ring'),
        overlay: token('overlay'),
        sidebar: { DEFAULT: token('sidebar'), hover: token('sidebar-hover'), deep: token('sidebar-deep') },
        // Legacy brand aliases kept so older class names still follow the theme.
        obsidian: { DEFAULT: token('sidebar'), hover: token('sidebar-hover'), deep: token('sidebar-deep') },
        platinum: { DEFAULT: token('muted'), well: token('accent'), border: token('border') },
        crimson: { DEFAULT: token('primary'), hover: token('primary-hover') },
        cobalt: { DEFAULT: token('secondary') },
      },
    },
  },
  plugins: [],
};
