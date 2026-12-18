import api from './api';

const body = (promise) => promise.then((response) => response.data);

export const productService = {
  getProducts: (params = {}) => body(api.get('/products', { params })),
  getProductById: (id) => body(api.get(`/products/${id}`)),
  getBestsellerProducts: () => body(api.get('/products/bestsellers')),
  getCategories: () => body(api.get('/products/categories')),
  getBrands: () => body(api.get('/products/brands')),
  createReview: (id, review) => body(api.post(`/products/${id}/reviews`, review)),

  // Admin
  createProduct: (product) => body(api.post('/products', product)),
  updateProduct: (id, product) => body(api.put(`/products/${id}`, product)),
  deleteProduct: (id) => body(api.delete(`/products/${id}`)),
  uploadImage: (file) => {
    const form = new FormData();
    form.append('image', file);
    return body(api.post('/upload', form));
  },
};
