import { API_URL } from './constants';

export const formatPrice = (amount) => `Rs ${Math.round(Number(amount) || 0).toLocaleString('en-PK')}`;

// What the card is charged. The backend does the same sum in config/stripe.js.
export const cardCharge = (items, deliveryFee, { pkrPerUnit }) => {
  const minor = (rupees) => Math.round((rupees * 100) / pkrPerUnit);
  return items.reduce((sum, i) => sum + minor(i.price) * i.quantity, 0) + minor(deliveryFee);
};

export const formatCharge = (minorUnits, currency) =>
  currency === 'pkr' ? formatPrice(minorUnits / 100) : `US$${(minorUnits / 100).toFixed(2)}`;

export const formatTime = (date) => new Date(date).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });

// Placed, but the card payment was not finished
export const awaitsPayment = (order) => order.paymentMethod === 'Card' && !order.isPaid && order.orderStatus === 'Pending';

export const formatDate = (date) =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const formatDateTime = (date) =>
  new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

export const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

// The short number shoppers read out on the phone
export const orderNumber = (id = '') => id.slice(-8).toUpperCase();

export const discountOf = ({ price, originalPrice }) =>
  originalPrice > price ? Math.round((1 - price / originalPrice) * 100) : 0;

// Uploaded images live on the backend; catalogue images live in /public
export const imageUrl = (src) => {
  if (!src) return '/images/products/generic.svg';
  return src.startsWith('/uploads/') ? new URL(src, API_URL).href : src;
};

// localStorage can be full, blocked or hold broken data. None of that should break the shop.
export const readStore = (key, fallback, store = window.localStorage) => {
  try {
    return JSON.parse(store.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

export const writeStore = (key, value, store = window.localStorage) => {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    /* Saving is a convenience, so carry on without it */
  }
};
