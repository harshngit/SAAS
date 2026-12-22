/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/landing/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Nunito Sans"', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // Emerald site theme
        brand: { DEFAULT: '#047857', light: '#07845f', soft: '#e2f7ee', dark: '#065f46' },
        navy: { DEFAULT: '#0b1437', 2: '#16204a' },
        ink: '#111827',
        muted: '#5b6478',
        line: '#e7e9f2',
        page: '#f7f8fc',
        sidebar: '#f2fbf7',
      },
      boxShadow: {
        card: '0 10px 30px -12px rgba(17,24,39,.18)',
        lift: '0 30px 60px -20px rgba(5,59,48,.32)',
      },
      keyframes: {
        bob: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-12px)' } },
        marquee: { to: { transform: 'translateX(-50%)' } },
        grow: { from: { height: '0' } },
        fadeUp: { from: { opacity: '0', transform: 'translateY(12px)' } },
        blob: {
          '0%,100%': { transform: 'translate(0,0) scale(1)' },
          '33%': { transform: 'translate(40px,-50px) scale(1.1)' },
          '66%': { transform: 'translate(-30px,30px) scale(0.92)' },
        },
        shine: { to: { backgroundPosition: '200% center' } },
        spinSlow: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        bob: 'bob 5s ease-in-out infinite',
        marquee: 'marquee 32s linear infinite',
        grow: 'grow 1.4s ease both',
        fadeUp: 'fadeUp .5s ease',
        blob: 'blob 18s ease-in-out infinite',
        shine: 'shine 4s linear infinite',
        spinSlow: 'spinSlow 18s linear infinite',
      },
    },
  },
  plugins: [],
}
