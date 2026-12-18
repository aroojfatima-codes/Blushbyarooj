import React from 'react';
import { Link } from 'react-router-dom';
import { FiHeart, FiShoppingBag } from 'react-icons/fi';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { discountOf } from '../../utils/helpers';
import Button from './Button';
import ProductImage, { tintOf } from './ProductImage';
import { Price, QuantityStepper, Stars, StepTag } from './Bits';

export const WishlistButton = ({ product, className = '' }) => {
  const { isInWishlist, toggleWishlist } = useWishlist();
  const saved = isInWishlist(product._id);
  return (
    <button
      type="button"
      onClick={() => toggleWishlist(product)}
      aria-pressed={saved}
      aria-label={`Save ${product.title} to wishlist`}
      title={saved ? 'Remove from wishlist' : 'Save to wishlist'}
      className={`grid h-11 w-11 place-items-center rounded-full bg-surface text-ink hover:text-rose ${className}`}
    >
      <FiHeart className={`h-5 w-5 ${saved ? 'fill-current text-rose' : ''}`} aria-hidden="true" />
    </button>
  );
};

// Shows "Add to cart", then turns into a quantity control once the item is in the cart
export const AddToCart = ({ product, size = 'sm' }) => {
  const { addToCart, quantityOf, updateQuantity, removeFromCart } = useCart();
  const inCart = quantityOf(product._id);

  if (product.countInStock < 1) {
    return <Button full size={size} variant="secondary" disabled>Out of stock</Button>;
  }
  if (inCart) {
    return (
      <QuantityStepper
        full
        label={product.title}
        value={inCart}
        max={product.countInStock}
        onChange={(q) => updateQuantity(product._id, q)}
        onRemove={() => removeFromCart(product._id)}
      />
    );
  }
  return (
    <Button full size={size} icon={FiShoppingBag} className="min-h-[44px] !px-2" onClick={() => addToCart(product)} aria-label={`Add ${product.title} to cart`}>
      Add to cart
    </Button>
  );
};

const ProductCard = ({ product, headingLevel: Heading = 'h3' }) => {
  const discount = discountOf(product);
  const soldOut = product.countInStock < 1;

  return (
    <article className="group relative flex h-full flex-col">
      <div className={`relative overflow-hidden rounded-2xl ${tintOf(product.category)}`}>
        <ProductImage
          src={product.image}
          className={`aspect-[5/6] w-full transition-transform duration-300 ease-out group-hover:-translate-y-1.5 ${soldOut ? 'opacity-50' : ''}`}
        />
        {(discount > 0 || soldOut || product.isNewArrival) && (
          <span className={`absolute left-2 top-2 rounded-lg px-2 py-1 text-xs font-semibold sm:left-3 sm:top-3 sm:text-sm ${discount && !soldOut ? 'bg-rose text-rose-on' : 'bg-surface text-ink'}`}>
            {soldOut ? 'Out of stock' : discount ? `${discount}% off` : 'New'}
          </span>
        )}
      </div>
      <WishlistButton product={product} className="absolute right-2 top-2 z-10 sm:right-3 sm:top-3" />

      <div className="flex flex-1 flex-col gap-1 pb-3 pt-3">
        <p className="text-sm text-muted">{product.brand}</p>
        <Heading className="font-medium leading-snug">
          {/* The link covers the whole picture and text, so the target is easy to hit */}
          <Link to={`/product/${product._id}`} className="after:absolute after:inset-x-0 after:bottom-14 after:top-0 group-hover:text-rose">
            {product.title}
          </Link>
        </Heading>
        <Stars rating={product.rating} count={product.numReviews} compact />
        <div className="mt-auto flex flex-col gap-1 pt-1">
          <StepTag product={product} />
          <Price product={product} />
          {product.countInStock > 0 && product.countInStock <= 5 && <p className="text-sm font-medium text-warn">Only {product.countInStock} left</p>}
        </div>
      </div>
      <div className="relative z-10">
        <AddToCart product={product} />
      </div>
    </article>
  );
};

export const ProductCardSkeleton = () => (
  <div aria-hidden="true">
    <div className="skeleton aspect-[5/6] w-full !rounded-2xl" />
    <div className="skeleton mt-3 h-4 w-1/3" />
    <div className="skeleton mt-2 h-5 w-4/5" />
    <div className="skeleton mt-2 h-4 w-1/2" />
    <div className="skeleton mt-3 h-6 w-2/5" />
    <div className="skeleton mt-3 h-11 w-full !rounded-xl" />
  </div>
);

export const ProductGrid = ({ products, loading, count = 8, className = 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4', headingLevel }) => (
  <div className={`grid gap-x-3 gap-y-8 sm:gap-x-5 sm:gap-y-10 ${className}`}>
    {loading
      ? Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={i} />)
      : products.map((p) => <ProductCard key={p._id} product={p} headingLevel={headingLevel} />)}
  </div>
);

export default ProductCard;
