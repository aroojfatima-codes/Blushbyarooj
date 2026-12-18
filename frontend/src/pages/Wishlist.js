import React from 'react';
import { useWishlist } from '../context/WishlistContext';
import { productService } from '../services/productService';
import { useAsync } from '../hooks/useAsync';
import { usePageTitle } from '../hooks/usePageTitle';
import { plural } from '../utils/helpers';
import { EmptyState } from '../components/UI/Bits';
import { ProductGrid } from '../components/UI/ProductCard';

const Wishlist = () => {
  usePageTitle('Wishlist');
  const { wishlistItems } = useWishlist();
  // Show today's price and stock, not the ones from the day it was saved
  const { data } = useAsync(
    () => (wishlistItems.length ? productService.getProducts({ ids: wishlistItems.map((i) => i._id).join(','), limit: 100 }).then((r) => r.data) : Promise.resolve([])),
    []
  );
  const items = wishlistItems.map((saved) => data?.find((p) => p._id === saved._id) || saved);

  if (!items.length) {
    return (
      <>
        <h1 className="sr-only">Wishlist</h1>
        <EmptyState image="/images/products/oud-rose-mist.svg" title="Nothing saved yet" action="Browse products" to="/products">Tap the heart on any product to keep it here for later.</EmptyState>
      </>
    );
  }
  return (
    <div className="wrap pt-6 lg:pt-10">
      <h1 className="title">Wishlist</h1>
      <p className="mb-6 mt-1 text-muted">{plural(items.length, 'product')}, saved on this device</p>
      <ProductGrid products={items} headingLevel="h2" />
    </div>
  );
};

export default Wishlist;
