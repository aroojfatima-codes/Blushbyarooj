import React from 'react';
import { FiCheckCircle, FiTruck } from 'react-icons/fi';
import { useCart } from '../../context/CartContext';
import { formatPrice, plural } from '../../utils/helpers';

export const DeliveryProgress = () => {
  const { subtotal, freeDeliveryFrom } = useCart();
  const left = freeDeliveryFrom - subtotal;
  const Icon = left > 0 ? FiTruck : FiCheckCircle;
  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-medium">
        <Icon className={`h-5 w-5 shrink-0 ${left > 0 ? 'text-muted' : 'text-pista-ink'}`} aria-hidden="true" />
        {left > 0 ? `Add ${formatPrice(left)} more for free delivery` : 'You get free delivery'}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-rose transition-[width] duration-500" style={{ width: `${Math.min(100, (subtotal / freeDeliveryFrom) * 100)}%` }} />
      </div>
    </div>
  );
};

export const Totals = ({ count, subtotal, deliveryFee, total, label = 'Total to pay' }) => (
  <dl className="space-y-2">
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{plural(count, 'item')}</dt>
      <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
    </div>
    <div className="flex justify-between gap-4">
      <dt className="text-muted">Delivery</dt>
      <dd className="tabular-nums">{deliveryFee ? formatPrice(deliveryFee) : 'Free'}</dd>
    </div>
    <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3 text-lg font-semibold">
      <dt>{label}</dt>
      <dd className="text-2xl tabular-nums">{formatPrice(total)}</dd>
    </div>
  </dl>
);
