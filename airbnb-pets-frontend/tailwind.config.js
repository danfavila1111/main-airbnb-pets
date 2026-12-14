const v = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        // Superficies (definidas en index.css)
        base: 'var(--bg-primary)',
        surface: 'var(--bg-secondary)',
        card: 'var(--bg-card)',
        elevated: 'var(--bg-elevated)',
        line: 'var(--border)',
        'line-strong': 'var(--border-strong)',
        // Texto
        fg: 'var(--text-primary)',
        soft: 'var(--text-secondary)',
        muted: 'var(--text-muted)',
        // Marca
        // Tonos claros: cambian en el tema claro (index.css) para conservar el contraste
        tint: v('tint'),
        brand: {
          200: v('c-brand-200'),
          300: v('c-brand-300'),
          400: v('c-brand-400'),
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
        },
        red: { 300: v('c-red-300'), 400: v('c-red-400') },
        amber: { 100: v('c-amber-100'), 200: v('c-amber-200'), 300: v('c-amber-300'), 400: v('c-amber-400') },
        emerald: { 300: v('c-emerald-300'), 400: v('c-emerald-400') },
        sky: { 200: v('c-sky-200'), 300: v('c-sky-300'), 400: v('c-sky-400') },
        orange: { 400: v('c-orange-400') },
        lime: { 400: v('c-lime-400') },
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        glow: '0 8px 24px -8px rgba(124,58,237,0.55)',
      },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'scale-in': { from: { opacity: 0, transform: 'scale(0.96) translateY(4px)' }, to: { opacity: 1, transform: 'scale(1) translateY(0)' } },
        'slide-in': { from: { opacity: 0, transform: 'translateY(-8px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        'slide-right': { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(0)' } },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'scale-in': 'scale-in 180ms ease-out',
        'slide-in': 'slide-in 200ms ease-out',
        'slide-right': 'slide-right 220ms ease-out',
      },
    },
  },
  plugins: [],
}
