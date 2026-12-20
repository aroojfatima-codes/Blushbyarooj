import React from 'react';

export const Mark = (props) => (
  <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M16 2C16.8 9.2 22.8 15.2 30 16C22.8 16.8 16.8 22.8 16 30C15.2 22.8 9.2 16.8 2 16C9.2 15.2 15.2 9.2 16 2Z" />
    <circle cx="25" cy="7" r="2" />
  </svg>
);

const Logo = () => (
  <span className="inline-flex items-center gap-2.5 text-ink">
    <Mark className="h-7 w-7 text-rose max-[359px]:hidden sm:h-8 sm:w-8" />
    <span className="whitespace-nowrap font-display text-xl font-bold leading-none sm:text-2xl">
      Glow <span className="font-semibold text-muted">Aura</span>
    </span>
  </span>
);

export default Logo;