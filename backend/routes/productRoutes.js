const express = require('express');
const router = express.Router();
const {
  getProducts,
  getProductById,
  getProductsByCategory,
  getFeaturedProducts,
  getBestsellerProducts,
  getNewArrivals,
  createProduct,
  updateProduct,
  deleteProduct,
  createProductReview,
  getCategories,
  getBrands
} = require('../controllers/productController');
const { protect, admin } = require('../middleware/auth');
const publicCache = require('../utils/publicCache');

// PUBLIC APIS (No login required)
router.route('/')
  .get(publicCache(30), getProducts)
  .post(protect, admin, createProduct);

// Get featured products
router.get('/featured', publicCache(60), getFeaturedProducts);

// Get bestseller products
router.get('/bestsellers', publicCache(60), getBestsellerProducts);

// Get new arrivals
router.get('/new', publicCache(60), getNewArrivals);

// Get all categories
router.get('/categories', publicCache(60), getCategories);

// Get all brands
router.get('/brands', publicCache(60), getBrands);

// Get products by category
router.get('/category/:category', publicCache(60), getProductsByCategory);

// Single product routes
router.route('/:id')
  .get(publicCache(60), getProductById)
  .put(protect, admin, updateProduct)
  .delete(protect, admin, deleteProduct);

// Product reviews
router.route('/:id/reviews')
  .post(protect, createProductReview);

module.exports = router;