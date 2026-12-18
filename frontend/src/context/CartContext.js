import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { storeService } from '../services/storeService';
import { plural, readStore, writeStore } from '../utils/helpers';
import { notify } from '../utils/notify';

const CartContext = createContext();
export const useCart = () => useContext(CartContext);

// Keep only what the cart shows, so an old copy of a product never hides a new price
const toItem = ({ _id, title, image, price, originalPrice, brand, subCategory, category, countInStock }, quantity) => ({
  _id, title, image, price, originalPrice, brand, subCategory, category, countInStock, quantity,
});

export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState(() => readStore('cart', []));
  const [delivery, setDelivery] = useState({ freeDeliveryFrom: 2500, deliveryFee: 200, card: { enabled: false } });
  const navigate = useNavigate();

  useEffect(() => writeStore('cart', cartItems), [cartItems]);

  useEffect(() => {
    storeService.getConfig().then(({ data }) => setDelivery(data)).catch(() => {});
    const otherTab = (e) => e.key === 'cart' && setCartItems(readStore('cart', []));
    window.addEventListener('storage', otherTab);
    return () => window.removeEventListener('storage', otherTab);
  }, []);

  const value = useMemo(() => {
    const quantityOf = (id) => cartItems.find((i) => i._id === id)?.quantity || 0;
    const viewCart = { action: 'View cart', onAction: () => navigate('/cart'), id: 'cart' };

    const merge = (items, additions) => {
      const next = [...items];
      for (const { product, quantity } of additions) {
        const at = next.findIndex((i) => i._id === product._id);
        const total = Math.min((at >= 0 ? next[at].quantity : 0) + quantity, product.countInStock);
        if (total < 1) continue;
        if (at >= 0) next[at] = toItem(product, total);
        else next.push(toItem(product, total));
      }
      return next;
    };

    const addToCart = (product, quantity = 1) => {
      const room = product.countInStock - quantityOf(product._id);
      if (room < 1) {
        notify(
          product.countInStock
            ? `You already have all ${product.countInStock} of these in your cart.`
            : `${product.title} is out of stock.`,
          { ...viewCart, type: 'error' }
        );
        return;
      }
      setCartItems((items) => merge(items, [{ product, quantity }]));
      notify(
        quantity > room
          ? `Added ${room}. That is all we have in stock.`
          : `Added ${quantity > 1 ? `${quantity} × ` : ''}${product.title}`,
        viewCart
      );
    };

    const addManyToCart = (products) => {
      const before = cartItems;
      setCartItems((items) => merge(items, products.map((p) => ({ product: p, quantity: p.quantity || 1 }))));
      notify(`Added ${plural(products.length, 'product')} to your cart`, {
        action: 'Undo', onAction: () => setCartItems(before), id: 'cart',
      });
    };

    const removeFromCart = (id) => {
      const before = cartItems;
      const item = cartItems.find((i) => i._id === id);
      setCartItems((items) => items.filter((i) => i._id !== id));
      if (item) {
        notify(`Removed ${item.title}`, { action: 'Undo', onAction: () => setCartItems(before), id: 'cart' });
      }
    };

    const subtotal = cartItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const deliveryFee = !cartItems.length || subtotal >= delivery.freeDeliveryFrom ? 0 : delivery.deliveryFee;

    return {
      cartItems,
      itemCount: cartItems.reduce((sum, i) => sum + i.quantity, 0),
      subtotal,
      deliveryFee,
      total: subtotal + deliveryFee,
      freeDeliveryFrom: delivery.freeDeliveryFrom,
      standardFee: delivery.deliveryFee,
      card: delivery.card || { enabled: false },
      quantityOf,
      addToCart,
      addManyToCart,
      removeFromCart,
      updateQuantity: (id, quantity) =>
        setCartItems((items) =>
          items.map((i) => (i._id === id ? { ...i, quantity: Math.max(1, Math.min(quantity, i.countInStock || 1)) } : i))
        ),
      // Emptying the cart by hand can be undone. Emptying it after an order is silent.
      clearCart: ({ silent } = {}) => {
        const before = cartItems;
        setCartItems([]);
        if (!silent) notify('Cart emptied', { action: 'Undo', onAction: () => setCartItems(before), id: 'cart' });
      },
      // Brings prices and stock up to date with the store
      syncCart: (fresh) =>
        setCartItems((items) =>
          items.map((i) => {
            const now = fresh.find((p) => p._id === i._id);
            return now ? toItem(now, i.quantity) : { ...i, countInStock: 0 };
          })
        ),
    };
  }, [cartItems, delivery, navigate]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};
