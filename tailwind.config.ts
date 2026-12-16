import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EEF3FF',
          100: '#DCE6FF',
          500: '#2F5FE0',
          600: '#1F4FD8',
          700: '#1740B0',
          900: '#0A1F5C',
        },
        gold: { 400: '#FFC83D', 500: '#FFB81C' },
      },
      fontFamily: { sans: ['var(--font-inter)', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
}

export default config
