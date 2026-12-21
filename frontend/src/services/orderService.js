import api from './api';
import { clearCache } from './cache';

const body = (promise) => promise.then((response) => response.data);
// Placing, cancelling or changing an order can change stock, so product data is refreshed next time
const fresh = (promise) => promise.then((value) => { clearCache(); return value; });

export const orderService = {
  createOrder: (order) => fresh(body(api.post('/orders', order))),
  getMyOrders: () => body(api.get('/orders/myorders')),
  getOrderById: (id) => body(api.get(`/orders/${id}`)),
  // Card payment happens on Stripe's page. These start it, check it, or drop it for cash.
  payByCard: (id) => body(api.post(`/orders/${id}/checkout`)),
  confirmPayment: (id) => body(api.post(`/orders/${id}/confirm-payment`)),
  payOnDelivery: (id) => body(api.put(`/orders/${id}/pay-on-delivery`)),
  cancelOrder: (id) => fresh(body(api.put(`/orders/${id}/cancel`))),

  // Admin
  getOrders: (params = {}) => body(api.get('/orders', { params })),
  getStats: () => body(api.get('/orders/stats')),
  updateOrderStatus: (id, status) => fresh(body(api.put(`/orders/${id}/status`, { status }))),
};
