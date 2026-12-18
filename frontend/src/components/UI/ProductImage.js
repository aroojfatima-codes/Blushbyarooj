import React, { useState } from 'react';
import { imageUrl } from '../../utils/helpers';
import { stepOf } from '../../utils/routine';

// Falls back to a plain bottle when a link is broken, so a card never shows a torn image
const ProductImage = ({ src, alt = '', className = '', eager }) => {
  const [failed, setFailed] = useState(null);
  const url = imageUrl(src);
  const isArt = failed === url || url.endsWith('.svg');

  return (
    <img
      src={failed === url ? '/images/products/generic.svg' : url}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      width="400"
      height="480"
      onError={() => setFailed(url)}
      className={`${isArt ? 'object-contain' : 'object-cover'} ${className}`}
    />
  );
};

// A soft backing colour. Skincare takes the colour of its routine step, so the steps are easy to spot.
const TINTS = ['', 'bg-tint-1', 'bg-tint-2', 'bg-tint-3', 'bg-tint-4', 'bg-tint-5'];
export const tintFor = (product) => TINTS[stepOf(product)?.number] || tintOf(product.category);

export const tintOf = (category) =>
  ['Hair Care', 'Body Care', 'Bath & Shower', "Men's Grooming"].includes(category) ? 'bg-pista' : 'bg-rose-soft';

export default ProductImage;
