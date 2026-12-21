import api from './api';
import { cached, clearCache } from './cache';

const body = (promise) => promise.then((response) => response.data);
const key = (path, params) => (params ? `${path}|${JSON.stringify(params)}` : path);
// After an admin change or a new review, the next visit must ask again
const fresh = (promise) => promise.then((value) => { clearCache(); return value; });

export const productService = {
  getProducts: (params = {}) => cached(key('/products', params), () => body(api.get('/products', { params }))),
  // Cart prices, stock and reviews must always be fresh, so this never uses the cache
  getLatest: (ids) => body(api.get('/products', { params: { ids: Array.isArray(ids) ? ids.join(',') : ids, limit: 100 } })),
  getProductById: (id) => cached(`/products/${id}`, () => body(api.get(`/products/${id}`))),
  getBestsellerProducts: () => cached('/products/bestsellers', () => body(api.get('/products/bestsellers'))),
  getCategories: () => cached('/products/categories', () => body(api.get('/products/categories'))),
  getBrands: () => cached('/products/brands', () => body(api.get('/products/brands'))),
  createReview: (id, review) => fresh(body(api.post(`/products/${id}/reviews`, review))),

  // Admin
  createProduct: (product) => fresh(body(api.post('/products', product))),
  updateProduct: (id, product) => fresh(body(api.put(`/products/${id}`, product))),
  deleteProduct: (id) => fresh(body(api.delete(`/products/${id}`))),
  uploadImage: (file) => {
    const form = new FormData();
    form.append('image', file);
    return body(api.post('/upload', form));
  },
};
