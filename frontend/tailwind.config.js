/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Primary brand accent: a deep, true forest green — deliberately not
        // the washed-out mint/sage that reads as "sloppy green" on a photo
        // background. Status semantics (success, warning, danger) stay on
        // Tailwind's standard greens/ambers/reds in StatusBadge.tsx — this
        // scale is for brand surfaces only (buttons, headers, logo mark,
        // focus rings).
        forest: {
          50: '#F1F7F3',
          100: '#DCEAE0',
          200: '#B9D5C2',
          300: '#8DB89C',
          400: '#5E9873',
          500: '#3F7A56',
          600: '#2E6344',
          700: '#234D35',
          800: '#1A3B28',
          900: '#122A1C',
        },
      },
      fontFamily: {
        // Playfair Display for headings reads as formal/editorial without
        // tipping into decorative — Inter carries all body/UI text so dense
        // dashboard screens stay legible at small sizes.
        display: ['Playfair Display', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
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
