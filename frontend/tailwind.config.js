/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: {
          DEFAULT: '#18181B',
          hover: '#27272A',
          deep: '#242021',
        },
        platinum: {
          DEFAULT: '#F4F5F7',
          well: '#ECEEF2',
          border: '#E4E4E7',
        },
        crimson: {
          DEFAULT: '#E9292D',
          hover: '#DC2626',
        },
        cobalt: {
          DEFAULT: '#4338CA',
        },
      },
    },
  },
  plugins: [],
};
