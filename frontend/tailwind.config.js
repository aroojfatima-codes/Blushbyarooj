const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Every colour is a token from styles/index.css, so light and dark stay in step
      colors: {
        page: token('page'),
        surface: token('surface'),
        subtle: token('subtle'),
        line: token('line'),
        field: token('field'),
        ink: token('ink'),
        muted: token('muted'),
        rose: { DEFAULT: token('rose'), strong: token('rose-strong'), soft: token('rose-soft'), on: token('on-rose') },
        pista: { DEFAULT: token('pista'), ink: token('pista-ink') },
        danger: { DEFAULT: token('danger'), soft: token('danger-soft') },
        warn: { DEFAULT: token('warn'), soft: token('warn-soft') },
        star: token('star'),
        off: { DEFAULT: token('off'), ink: token('off-ink') },
        tint: { 1: token('tint-1'), 2: token('tint-2'), 3: token('tint-3'), 4: token('tint-4'), 5: token('tint-5') },
        step: { 1: '#3D1431', 2: '#7C1D4E', 3: '#B81D5B', 4: '#EC7F9B', 5: '#F6BA97' },
      },
      fontFamily: {
        sans: ['"Readex Pro Variable"', 'system-ui', 'sans-serif'],
        display: ['"El Messiri"', '"Readex Pro Variable"', 'serif'],
      },
      screens: { xs: '420px' },
      keyframes: {
        rise: { from: { transform: 'translateY(40%)', opacity: 0 }, to: { transform: 'none', opacity: 1 } },
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        pop: { '0%': { transform: 'scale(.4)' }, '60%': { transform: 'scale(1.2)' }, '100%': { transform: 'none' } },
        climb: { '0%, 100%': { transform: 'scaleY(.45)' }, '50%': { transform: 'none' } },
        loadbar: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(250%)' } },
      },
      animation: {
        rise: 'rise .22s cubic-bezier(.2,.8,.2,1) both',
        'fade-in': 'fade-in .2s ease-out both',
        pop: 'pop .2s ease-out',
        climb: 'climb 1.1s ease-in-out infinite',
        loadbar: 'loadbar 1.1s ease-in-out infinite',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')({ strategy: 'class' })],
};
