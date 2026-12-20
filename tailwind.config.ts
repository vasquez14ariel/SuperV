import type { Config } from 'tailwindcss';

const c = (v: string) => `rgb(var(${v}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('--bg'),
        bg2: c('--bg2'),
        card: c('--card'),
        fg: c('--fg'),
        muted: c('--muted'),
        primary: c('--primary'),
        accent: c('--accent'),
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
      },
      boxShadow: { glow: '0 0 30px rgb(var(--primary) / 0.25)' },
      keyframes: {
        fadeUp: { '0%': { opacity: '0', transform: 'translateY(12px)' }, '100%': { opacity: '1', transform: 'none' } },
        pulseGlow: { '0%,100%': { opacity: '.5' }, '50%': { opacity: '1' } },
      },
      animation: { fadeUp: 'fadeUp .5s ease both', pulseGlow: 'pulseGlow 3s ease-in-out infinite' },
    },
  },
  plugins: [],
};
export default config;
