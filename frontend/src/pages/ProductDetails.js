import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiCheck, FiShoppingBag, FiTruck } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { productService } from '../services/productService';
import { useAsync } from '../hooks/useAsync';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { recentlyViewed } from '../hooks/useRecent';
import { notify } from '../utils/notify';
import { discountOf, formatDate, formatPrice, plural } from '../utils/helpers';
import { STORE } from '../utils/constants';
import { STEPS, stepOf } from '../utils/routine';
import Button from '../components/UI/Button';
import Alert, { LoadError } from '../components/UI/Alert';
import { TextArea } from '../components/UI/Field';
import ProductImage, { tintFor } from '../components/UI/ProductImage';
import { Breadcrumbs, EmptyState, Price, QuantityStepper, Stars, StockNote } from '../components/UI/Bits';
import { ProductGrid, WishlistButton } from '../components/UI/ProductCard';

// Shows where this product goes in a routine, and links to what comes before and after
const RoutinePlace = ({ product }) => {
  const step = stepOf(product);
  if (!step) return null;
  const before = STEPS[step.number - 2];
  const after = STEPS[step.number];
  return (
    <div className="rounded-2xl bg-subtle p-4">
      <p className="font-medium">
        Step {step.number} of 5: {step.label}.{' '}
        <span className="font-normal text-muted">
          Use it {before ? `after your ${before.noun}` : 'first'}{after ? ` and before your ${after.noun}` : ', as the last step'}. {step.when}.
        </span>
      </p>
      <ol className="mt-3 flex items-end gap-1" aria-label="Routine steps">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex-1">
            <Link
              to={`/products?step=${s.key}`}
              aria-label={`Shop step ${s.number}, ${s.label}`}
              aria-current={s === step ? 'step' : undefined}
              className={`flex items-center justify-center rounded-md text-sm font-semibold hover:opacity-100 ${s === step ? s.block : 'bg-line text-ink'}`}
              style={{ height: `${1.9 + i * 0.35}rem` }}
            >
              {s.number}
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
};

const RatingInput = ({ value, onChange, error }) => {
  const words = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium">Your rating</legend>
      <div className="flex items-center">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="cursor-pointer rounded-lg p-1.5 focus-within:outline focus-within:outline-[3px] focus-within:outline-rose">
            <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" aria-label={`${n} out of 5, ${words[n]}`} />
            <svg viewBox="0 0 20 20" className="h-8 w-8" aria-hidden="true"><path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z" fill={n <= value ? 'rgb(var(--star))' : 'rgb(var(--line))'} /></svg>
          </label>
        ))}
        <span className="ml-2 font-medium" aria-hidden="true">{words[value]}</span>
      </div>
      {error && <p className="mt-1 text-sm font-medium text-danger">{error}</p>}
    </fieldset>
  );
};

const Reviews = ({ product, onPosted }) => {
  const { user } = useAuth();
  const mine = user && product.reviews.find((r) => r.user === user._id);
  const { field, submit, saving, formError, values, setValue, errors, formRef } = useForm(
    { rating: 0, comment: '' },
    { rating: (v) => (v ? '' : 'Choose a star rating'), comment: (v) => (v.trim() ? '' : 'Write a few words about the product') }
  );
  const save = submit(async (review) => {
    await productService.createReview(product._id, review);
    notify('Review posted. Thank you.');
    onPosted();
  });

  return (
    <section className="mt-14 grid gap-8 lg:grid-cols-[20rem_1fr] lg:gap-14" id="reviews">
      <div>
        <h2 className="heading">Reviews</h2>
        {product.numReviews > 0 && <div className="mt-2"><Stars rating={product.rating} count={product.numReviews} size="h-5 w-5" /></div>}
        <div className="mt-5">
          {!user ? (
            <p className="text-muted"><Link to="/signin" state={{ from: `/product/${product._id}`, reason: 'Sign in to write a review.' }} className="link">Sign in</Link> to write a review.</p>
          ) : mine ? (
            <p className="text-muted">You reviewed this on {formatDate(mine.createdAt)}.</p>
          ) : (
            <form ref={formRef} onSubmit={save} noValidate className="space-y-4">
              {formError && <Alert title="Review not posted">{formError}</Alert>}
              <RatingInput value={values.rating} onChange={(n) => setValue('rating', n)} error={errors.rating} />
              <TextArea label="Your review" hint="What is your skin type, and how did it work for you?" maxLength={1000} {...field('comment')} />
              <Button type="submit" variant="secondary" loading={saving} loadingText="Posting">Post review</Button>
            </form>
          )}
        </div>
      </div>
      {product.reviews.length ? (
        <ul className="divide-y divide-line">
          {[...product.reviews].reverse().map((r) => (
            <li key={r._id} className="py-5 first:pt-0">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{r.name}</p><p className="text-sm text-muted">{formatDate(r.createdAt)}</p></div>
              <Stars rating={r.rating} />
              <p className="mt-1.5 break-words">{r.comment}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-subtle p-6 text-muted">No reviews yet. If you have used this, your review helps the next person choose.</p>
      )}
    </section>
  );
};

const Loading = () => (
  <div role="status" className="wrap grid gap-8 pt-10 md:grid-cols-2 lg:gap-14">
    <div className="skeleton aspect-square !rounded-3xl" />
    <div className="space-y-4"><div className="skeleton h-5 w-1/4" /><div className="skeleton h-10 w-4/5" /><div className="skeleton h-5 w-1/3" /><div className="skeleton h-24 w-full" /><div className="skeleton h-12 w-full" /></div>
    <span className="sr-only">Loading product</span>
  </div>
);

const ProductDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart, quantityOf, freeDeliveryFrom, standardFee, card } = useCart();
  const [quantity, setQuantity] = useState(1);
  const { data: product, error, reload } = useAsync(() => productService.getProductById(id).then((r) => r.data), [id]);
  usePageTitle(product?.title);

  useEffect(() => setQuantity(1), [id]);
  useEffect(() => {
    if (product?._id === id) recentlyViewed.add(id);
  }, [product, id]);

  if (error?.status === 404) {
    return <EmptyState wholePage image="/images/products/generic.svg" title="We do not sell this any more" action="See all products" to="/products">The product may have been removed, or the link may be wrong.</EmptyState>;
  }
  if (error) return <div className="wrap pt-10"><LoadError error={error} onRetry={reload} title="This product did not load" /></div>;
  if (!product || product._id !== id) return <Loading />;

  const inCart = quantityOf(id);
  const room = product.countInStock - inCart;
  const discount = discountOf(product);
  const step = stepOf(product);
  const facts = [['Skin type', product.skinType.includes('All') ? 'All skin types' : product.skinType.join(', ')], ['Size', product.volume || product.weight], ['Key ingredients', product.ingredients.join(', ')]].filter(([, v]) => v);

  return (
    <div className="wrap pb-24 pt-5 md:pb-8 lg:pt-8">
      <Breadcrumbs trail={[{ label: 'Shop', to: '/products' }, { label: product.category, to: `/products?category=${encodeURIComponent(product.category)}` }, { label: product.title }]} />

      <div className="grid items-start gap-8 md:grid-cols-2 lg:gap-14">
        {/* The panel takes the colour and number of the routine step */}
        <div className={`relative -mx-4 overflow-hidden sm:mx-0 sm:rounded-[2rem] md:sticky md:top-24 ${step ? step.block : tintFor(product)}`}>
          {step && <span aria-hidden="true" className="absolute -right-2 -top-6 select-none font-display text-[22rem] font-bold leading-none opacity-[.16] lg:text-[34rem]">{step.number}</span>}
          <ProductImage src={product.image} alt={product.title} eager className="relative mx-auto aspect-square max-h-[46vh] w-full pb-12 pt-4 animate-rise sm:max-h-[60vh] sm:pb-4 md:max-h-none md:py-8" />
          {discount > 0 && <span className="absolute left-4 top-4 rounded-full bg-surface px-3.5 py-1.5 font-semibold text-ink">{discount}% off</span>}
          <WishlistButton product={product} className="absolute right-4 top-4" />
        </div>

        <div className="relative -mx-4 -mt-16 rounded-t-[2rem] bg-page px-4 pt-6 sm:mx-0 sm:mt-0 sm:rounded-none sm:px-0 sm:pt-0">
          <Link to={`/products?brand=${encodeURIComponent(product.brand)}`} className="inline-flex min-h-[32px] items-center text-muted hover:text-rose hover:underline">{product.brand}</Link>
          <h1 className="title">{product.title}</h1>
          <a href="#reviews" className="mt-2 inline-flex min-h-[32px] items-center rounded hover:underline"><Stars rating={product.rating} count={product.numReviews} /></a>

          <div className="mt-4"><Price product={product} large /></div>
          {discount > 0 && <p className="mt-1 font-medium text-rose">You save {formatPrice(product.originalPrice - product.price)}</p>}
          <p className="mt-4 max-w-prose text-lg">{product.description}</p>

          <ul className="mt-4 space-y-1.5">
            {product.benefits.map((b) => <li key={b} className="flex items-center gap-2.5"><FiCheck className="h-5 w-5 shrink-0 text-pista-ink" aria-hidden="true" />{b}</li>)}
          </ul>

          <div className="mt-6 space-y-3">
            <StockNote count={product.countInStock} />
            {product.countInStock > 0 ? (
              <>
                {/* On phones this bar stays in reach above the bottom menu */}
                <div className="fixed inset-x-0 bottom-0 z-20 flex gap-3 border-t border-line bg-page px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 md:static md:border-0 md:bg-transparent md:p-0">
                  <QuantityStepper label={product.title} value={quantity} max={Math.max(1, room)} onChange={setQuantity} />
                  <Button className="min-h-[44px] flex-1 !px-3" icon={FiShoppingBag} disabled={room < 1} onClick={() => { addToCart(product, quantity); setQuantity(1); }}>
                    {room < 1 ? 'All in your cart' : `Add, ${formatPrice(product.price * quantity)}`}
                  </Button>
                </div>
                {inCart > 0 && <p className="text-muted">{plural(inCart, 'is', 'are')} in your cart. <Link to="/cart" className="link">View cart</Link></p>}
              </>
            ) : (
              <Alert tone="info" title="This is sold out" action={<Button size="sm" variant="secondary" onClick={() => navigate(stepOf(product) ? `/products?step=${stepOf(product).key}&inStock=true` : `/products?category=${encodeURIComponent(product.category)}&inStock=true`)}>See similar products in stock</Button>}>
                Save it to your wishlist to find it again easily.
              </Alert>
            )}
            <p className="flex items-start gap-2.5 text-muted"><FiTruck className="mt-1 shrink-0" aria-hidden="true" /><span>Arrives in {STORE.deliveryTime}. Delivery is {formatPrice(standardFee)}, or free from {formatPrice(freeDeliveryFrom)}. {card.enabled ? 'Pay by card, or in cash when it arrives.' : 'Pay cash when it arrives.'}</span></p>
          </div>

          <div className="mt-6"><RoutinePlace product={product} /></div>

          {product.howToUse && <section className="mt-8"><h2 className="font-display text-2xl font-bold">How to use</h2><p className="mt-1.5 max-w-prose">{product.howToUse}</p></section>}
          <section className="mt-8">
            <h2 className="font-display text-2xl font-bold">Details</h2>
            <dl className="mt-2 divide-y divide-line">
              {facts.map(([term, value]) => <div key={term} className="grid grid-cols-[8.5rem_1fr] gap-4 py-3"><dt className="text-muted">{term}</dt><dd>{value}</dd></div>)}
            </dl>
          </section>
          <p className="mt-4 text-sm text-muted">New to this product? Try a little on your inner arm first. Stop using it if your skin reacts.</p>
        </div>
      </div>

      <Reviews key={product._id} product={product} onPosted={reload} />

      {product.relatedProducts?.length > 0 && (
        <section className="mt-14"><h2 className="heading mb-6">More in {product.category}</h2><ProductGrid products={product.relatedProducts} /></section>
      )}
    </div>
  );
};

export default ProductDetails;
