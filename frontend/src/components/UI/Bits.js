// Small display pieces used across the shop
import React from 'react';
import { Link } from 'react-router-dom';
import { FiChevronRight, FiMinus, FiPlus, FiTrash2 } from 'react-icons/fi';
import { discountOf, formatPrice, plural } from '../../utils/helpers';
import { stepOf } from '../../utils/routine';
import Button from './Button';

const STAR = 'M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z';

export const Stars = ({ rating = 0, count, size = 'h-4 w-4', compact }) => {
  if (count === 0) return <p className="text-sm text-muted">No reviews yet</p>;
  return (
    <p className="flex items-center gap-1.5 text-sm">
      <span className="relative inline-flex" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <svg key={i} viewBox="0 0 20 20" className={`${size} ${compact && i ? 'hidden sm:block' : ''}`}>
            <path d={STAR} fill="rgb(var(--line))" />
            <path d={STAR} fill="rgb(var(--star))" style={{ clipPath: `inset(0 ${100 - Math.max(0, Math.min(1, rating - i)) * 100}% 0 0)` }} />
          </svg>
        ))}
      </span>
      <span className="sr-only">Rated {rating.toFixed(1)} out of 5{count !== undefined && `, ${plural(count, 'review')}`}</span>
      <span aria-hidden="true" className="text-muted">
        <span className="font-medium text-ink">{rating.toFixed(1)}</span>
        {count !== undefined && ` (${count})`}
      </span>
    </p>
  );
};

export const Price = ({ product, large }) => (
  <p className="flex flex-wrap items-baseline gap-x-2">
    <span className={`font-semibold tabular-nums ${large ? 'text-3xl' : 'text-lg'}`}>{formatPrice(product.price)}</span>
    {discountOf(product) > 0 && (
      <span className={`tabular-nums text-muted line-through ${large ? 'text-lg' : 'text-sm'}`}>
        <span className="sr-only">Was </span>
        {formatPrice(product.originalPrice)}
      </span>
    )}
  </p>
);

export const StepTag = ({ product, full }) => {
  const step = stepOf(product);
  if (!step) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <span className={`grid h-5 w-5 place-items-center rounded-md text-xs font-semibold ${step.block}`} aria-hidden="true">{step.number}</span>
      <span><span className="sr-only">Step {step.number}: </span>{step.label}</span>
      {full && <span className="font-normal text-muted">Step {step.number} of 5</span>}
    </span>
  );
};

export const StockNote = ({ count }) => {
  if (count < 1) return <p className="text-sm font-medium text-danger">Out of stock</p>;
  if (count <= 5) return <p className="text-sm font-medium text-warn">Only {count} left</p>;
  return <p className="text-sm font-medium text-pista-ink">In stock</p>;
};

const STATUS = {
  Pending: 'bg-warn-soft text-warn',
  Processing: 'bg-warn-soft text-warn',
  Shipped: 'bg-rose-soft text-rose-strong',
  Delivered: 'bg-pista text-pista-ink',
  Cancelled: 'bg-danger-soft text-danger',
};

export const StatusBadge = ({ status, unpaid }) => (
  <span className={`inline-flex shrink-0 items-center rounded-lg px-2.5 py-1 text-sm font-semibold ${STATUS[status]}`}>{unpaid ? 'Not paid yet' : status}</span>
);

export const QuantityStepper = ({ value, max, onChange, onRemove, label, full, filled }) => {
  const removes = value <= 1 && onRemove;
  const button = `grid h-full w-11 shrink-0 place-items-center rounded-full disabled:cursor-not-allowed ${filled ? 'hover:bg-rose-strong disabled:opacity-50' : 'hover:bg-subtle disabled:text-muted/60 disabled:hover:bg-transparent'}`;
  return (
    <div role="group" aria-label={`Quantity of ${label}`} className={`inline-flex h-11 items-center justify-between rounded-full ${filled ? 'bg-rose text-rose-on shadow-lg' : 'border border-field bg-surface'} ${full ? 'w-full' : ''}`}>
      <button
        type="button"
        className={button}
        disabled={value <= 1 && !onRemove}
        onClick={() => (removes ? onRemove() : onChange(value - 1))}
        aria-label={removes ? `Remove ${label}` : 'One less'}
      >
        {removes ? <FiTrash2 aria-hidden="true" /> : <FiMinus aria-hidden="true" />}
      </button>
      <span className={`${filled ? 'min-w-[1.25rem]' : 'min-w-[2rem]'} text-center font-semibold tabular-nums`} aria-live="polite">{value}</span>
      <button type="button" className={button} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={value >= max ? 'No more in stock' : 'One more'}>
        <FiPlus aria-hidden="true" />
      </button>
    </div>
  );
};

export const Breadcrumbs = ({ trail }) => (
  <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted">
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {trail.map(({ label, to }, i) => (
        <li key={label} className="flex min-w-0 items-center gap-1.5">
          {i > 0 && <FiChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          {to ? (
            <Link to={to} className="py-1 hover:text-rose hover:underline">{label}</Link>
          ) : (
            <span aria-current="page" className="text-ink">{label}</span>
          )}
        </li>
      ))}
    </ol>
  </nav>
);

export const EmptyState = ({ image, title, children, action, to, onAction, secondary, wholePage }) => {
  const Heading = wholePage ? 'h1' : 'h2';
  return (
    <div className="mx-auto max-w-lg px-4 py-10 text-center sm:py-16">
      {image && <img src={image} alt="" className="mx-auto mb-2 h-44 w-auto" width="147" height="176" />}
      <Heading className="heading">{title}</Heading>
      <p className="mx-auto mt-2 max-w-md text-muted">{children}</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Button to={to} onClick={onAction}>{action}</Button>
        {secondary}
      </div>
    </div>
  );
};
