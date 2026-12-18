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
        loadbar: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(250%)' } },
      },
      animation: {
        rise: 'rise .7s cubic-bezier(.2,.8,.2,1) both',
        'fade-in': 'fade-in .25s ease-out both',
        loadbar: 'loadbar 1.1s ease-in-out infinite',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')({ strategy: 'class' })],
};
