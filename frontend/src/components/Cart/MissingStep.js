import React from 'react';
import { Link } from 'react-router-dom';
import { FiPlus } from 'react-icons/fi';
import { useCart } from '../../context/CartContext';
import { productService } from '../../services/productService';
import { useAsync } from '../../hooks/useAsync';
import { formatPrice } from '../../utils/helpers';
import { STEPS, stepOf } from '../../utils/routine';
import Button from '../UI/Button';
import ProductImage, { tintFor } from '../UI/ProductImage';

// Suggests one product: the first routine step the cart does not cover yet
const MissingStep = () => {
  const { cartItems, addToCart } = useCart();
  const have = cartItems.map((i) => stepOf(i)?.key).filter(Boolean);
  const step = have.length > 0 && !cartItems.some((i) => i.category === 'Gift Sets') ? STEPS.find((s) => !have.includes(s.key)) : null;
  const { data } = useAsync(
    () => (step ? productService.getProducts({ subCategory: step.subs.join(','), inStock: true, sort: 'popular', limit: 1 }).then((r) => ({ step, product: r.data[0] })) : Promise.resolve(null)),
    [step?.key]
  );
  if (!step || !data?.product || data.step !== step) return null;
  const { product } = data;
  return (
    <section className="mt-6 flex items-center gap-4 rounded-3xl bg-pista p-3 pr-4" aria-label="Suggested for your routine">
      <Link to={`/product/${product._id}`} tabIndex={-1} aria-hidden="true" className={`h-24 w-20 shrink-0 overflow-hidden rounded-2xl ${tintFor(product)}`}><ProductImage src={product.image} className="h-full w-full" /></Link>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm text-pista-ink">No {step.noun} in your cart yet</h2>
        <Link to={`/product/${product._id}`} className="block font-medium leading-snug hover:underline">{product.title}</Link>
        <p className="font-semibold tabular-nums">{formatPrice(product.price)}</p>
      </div>
      <Button size="sm" icon={FiPlus} className="min-h-[44px]" onClick={() => addToCart(product)} aria-label={`Add ${product.title} to cart`}>Add</Button>
    </section>
  );
};

export default MissingStep;
