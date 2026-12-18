import React from 'react';
import { Link } from 'react-router-dom';
import { FiTrash2 } from 'react-icons/fi';
import { useCart } from '../../context/CartContext';
import { formatPrice } from '../../utils/helpers';
import ProductImage, { tintOf } from '../UI/ProductImage';
import { QuantityStepper, StepTag } from '../UI/Bits';

const CartItem = ({ item }) => {
  const { updateQuantity, removeFromCart } = useCart();
  const soldOut = item.countInStock < 1;
  const tooMany = !soldOut && item.quantity > item.countInStock;

  return (
    <li className="flex gap-4 py-5">
      <Link to={`/product/${item._id}`} tabIndex={-1} aria-hidden="true" className={`h-28 w-24 shrink-0 overflow-hidden rounded-xl sm:h-32 sm:w-28 ${tintOf(item.category)}`}>
        <ProductImage src={item.image} className="h-full w-full" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted">{item.brand}</p>
            <h2 className="font-medium leading-snug">
              <Link to={`/product/${item._id}`} className="hover:text-rose hover:underline">{item.title}</Link>
            </h2>
          </div>
          <p className="shrink-0 text-lg font-semibold tabular-nums">{formatPrice(item.price * item.quantity)}</p>
        </div>
        <StepTag product={item} />
        {item.quantity > 1 && <p className="text-sm text-muted">{formatPrice(item.price)} each</p>}
        {soldOut && <p className="text-sm font-medium text-danger">This sold out. Remove it to check out.</p>}
        {tooMany && (
          <p className="text-sm font-medium text-danger">
            Only {item.countInStock} left.{' '}
            <button type="button" className="underline underline-offset-4" onClick={() => updateQuantity(item._id, item.countInStock)}>
              Change to {item.countInStock}
            </button>
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-2 pt-2">
          {!soldOut && (
            <QuantityStepper label={item.title} value={item.quantity} max={item.countInStock} onChange={(q) => updateQuantity(item._id, q)} />
          )}
          <button
            type="button"
            onClick={() => removeFromCart(item._id)}
            aria-label={`Remove ${item.title}`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-danger"
          >
            <FiTrash2 aria-hidden="true" /> Remove
          </button>
        </div>
      </div>
    </li>
  );
};

export default CartItem;
