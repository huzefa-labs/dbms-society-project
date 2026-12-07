/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Primary brand accent: a grounded copper/terracotta, deliberately away
        // from the generic blue/green SaaS palette. Status semantics (success,
        // warning, danger) stay on Tailwind's standard greens/ambers/reds in
        // StatusBadge.tsx — this scale is for brand surfaces only (buttons,
        // headers, logo mark, focus rings).
        terracotta: {
          50: '#FBF4F0',
          100: '#F5E1D8',
          200: '#E8BFA8',
          300: '#D89875',
          400: '#C77A4E',
          500: '#B5612F',
          600: '#9C4D23',
          700: '#7D3D1C',
          800: '#652F16',
          900: '#4D2412',
        },
      },
      fontFamily: {
        display: ['Outfit', 'system-ui', 'sans-serif'],
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        fadeInUp: {
          '0%': { opacity: 0, transform: 'translateY(8px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: 0 },
          '100%': { opacity: 1 },
        },
        kenBurns: {
          '0%': { transform: 'scale(1)' },
          '100%': { transform: 'scale(1.08)' },
        },
        portalMark: {
          '0%': { opacity: 0, transform: 'scale(0.94)' },
          '100%': { opacity: 1, transform: 'scale(1)' },
        },
        portalSweep: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(300%)' },
        },
        floatSlow: {
          '0%, 100%': { transform: 'translate(0, 0)' },
          '50%': { transform: 'translate(24px, -32px)' },
        },
        floatSlowReverse: {
          '0%, 100%': { transform: 'translate(0, 0)' },
          '50%': { transform: 'translate(-28px, 24px)' },
        },
        droneShot: {
          '0%': { transform: 'scale(1.1) translate(0%, 0%)' },
          '50%': { transform: 'scale(1.18) translate(-1.5%, -1%)' },
          '100%': { transform: 'scale(1.1) translate(0%, 0%)' },
        },
      },
      animation: {
        'fade-in-up': 'fadeInUp 0.5s cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-in': 'fadeIn 1s cubic-bezier(0.16, 1, 0.3, 1) both',
        'ken-burns': 'kenBurns 25s cubic-bezier(0.16, 1, 0.3, 1) infinite alternate',
        'portal-mark': 'portalMark 0.6s cubic-bezier(0.16, 1, 0.3, 1) both',
        'portal-sweep': 'portalSweep 1.1s cubic-bezier(0.65, 0, 0.35, 1) infinite',
        'float-slow': 'floatSlow 14s ease-in-out infinite',
        'float-slow-reverse': 'floatSlowReverse 18s ease-in-out infinite',
        'drone-shot': 'droneShot 45s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
