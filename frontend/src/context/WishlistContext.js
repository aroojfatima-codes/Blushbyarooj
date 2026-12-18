import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { readStore, writeStore } from '../utils/helpers';
import { notify } from '../utils/notify';

const WishlistContext = createContext();
export const useWishlist = () => useContext(WishlistContext);

export const WishlistProvider = ({ children }) => {
  const [wishlistItems, setWishlistItems] = useState(() => readStore('wishlist', []));
  const navigate = useNavigate();

  useEffect(() => writeStore('wishlist', wishlistItems), [wishlistItems]);

  const value = useMemo(() => {
    const isInWishlist = (id) => wishlistItems.some((i) => i._id === id);
    return {
      wishlistItems,
      isInWishlist,
      toggleWishlist: (product) => {
        const before = wishlistItems;
        if (isInWishlist(product._id)) {
          setWishlistItems((items) => items.filter((i) => i._id !== product._id));
          notify('Removed from your wishlist', { action: 'Undo', onAction: () => setWishlistItems(before), id: 'wishlist' });
        } else {
          setWishlistItems((items) => [product, ...items]);
          notify('Saved to your wishlist', { action: 'View wishlist', onAction: () => navigate('/wishlist'), id: 'wishlist' });
        }
      },
    };
  }, [wishlistItems, navigate]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
};
