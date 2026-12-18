import React, { forwardRef } from 'react';
import { Link } from 'react-router-dom';

const VARIANTS = {
  primary: 'bg-rose text-rose-on hover:bg-rose-strong',
  secondary: 'border border-field bg-surface text-ink hover:border-ink hover:bg-subtle',
  quiet: 'text-ink hover:bg-subtle',
  danger: 'border border-danger bg-surface text-danger hover:bg-danger-soft',
  dangerSolid: 'bg-danger text-page hover:opacity-90',
};

const SIZES = {
  sm: 'min-h-[40px] px-3.5 py-2 text-sm',
  md: 'min-h-[48px] px-5 py-2.5 text-base',
  lg: 'min-h-[54px] px-7 py-3 text-base sm:text-lg',
};

export const Spinner = ({ className = 'h-5 w-5' }) => (
  <svg viewBox="0 0 24 24" className={`animate-spin ${className}`} aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" opacity=".25" />
    <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

// The one button in the app. Pass `to` and it becomes a link that looks the same.
const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', to, loading, loadingText, icon: Icon, full, className = '', children, disabled, ...props },
  ref
) {
  const classes = `inline-flex select-none items-center justify-center gap-2 rounded-full text-center font-semibold leading-tight transition duration-150 active:scale-[.98]
    aria-disabled:cursor-not-allowed aria-disabled:opacity-60 disabled:cursor-not-allowed disabled:opacity-50
    ${VARIANTS[variant]} ${SIZES[size]} ${full ? 'w-full' : ''} ${className}`;
  const content = (
    <>
      {loading ? <Spinner /> : Icon && <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />}
      {loading && loadingText ? loadingText : children}
    </>
  );

  if (to) {
    return (
      <Link ref={ref} to={to} className={classes} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button ref={ref} type="button" className={classes} disabled={disabled} aria-disabled={loading || undefined} aria-busy={loading || undefined} {...props}>
      {content}
    </button>
  );
});

export default Button;
