const asyncHandler = require('express-async-handler');
const Product = require('../models/Product');
const httpError = require('../utils/httpError');

const SORTS = {
  newest: { createdAt: -1, _id: 1 },
  'price-asc': { price: 1, _id: 1 },
  'price-desc': { price: -1, _id: 1 },
  'rating-desc': { rating: -1, numReviews: -1, _id: 1 },
  popular: { isBestSeller: -1, numReviews: -1, _id: 1 },
};

const SEARCH_FIELDS = ['title', 'brand', 'category', 'subCategory', 'ingredients', 'benefits'];
const CARD_FIELDS = '-reviews -howToUse';

const list = (value) => String(value).split(',').map((v) => v.trim()).filter(Boolean);
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildQuery = (q) => {
  const query = {};

  // Every word must match somewhere, and half-typed words count ("moist" finds moisturiser)
  if (q.keyword) {
    const words = String(q.keyword).slice(0, 80).split(/\s+/).filter(Boolean);
    query.$and = words.map((word) => {
      // Accept both spellings of moisturise/moisturize
      const regex = new RegExp(escapeRegex(word).replace(/[sz](?=e|i|a)/gi, '[sz]'), 'i');
      return { $or: SEARCH_FIELDS.map((field) => ({ [field]: regex })) };
    });
  }
  if (q.category) query.category = { $in: list(q.category) };
  if (q.subCategory) query.subCategory = { $in: list(q.subCategory) };
  if (q.brand) query.brand = { $in: list(q.brand) };
  // Products made for "All" skin types suit every skin type
  if (q.skinType) query.skinType = { $in: [...list(q.skinType), 'All'] };
  if (q.ids) query._id = { $in: list(q.ids).filter((id) => /^[a-f\d]{24}$/i.test(id)) };

  const min = Number(q.minPrice);
  const max = Number(q.maxPrice);
  if (q.minPrice && !Number.isNaN(min)) query.price = { ...query.price, $gte: min };
  if (q.maxPrice && !Number.isNaN(max)) query.price = { ...query.price, $lte: max };
  if (Number(q.minRating)) query.rating = { $gte: Number(q.minRating) };

  if (q.inStock === 'true') query.countInStock = { $gt: 0 };
  if (q.onSale === 'true') query.originalPrice = { $gt: 0 };
  for (const flag of ['isFeatured', 'isBestSeller', 'isNewArrival']) {
    if (q[flag] === 'true') query[flag] = true;
  }
  return query;
};

// @route GET /api/products
const getProducts = asyncHandler(async (req, res) => {
  const pageSize = Math.min(Math.max(Number(req.query.limit) || 12, 1), 100);
  const page = Math.max(Number(req.query.pageNumber) || 1, 1);
  const query = buildQuery(req.query);

  const [total, products] = await Promise.all([
    Product.countDocuments(query),
    Product.find(query)
      .select(CARD_FIELDS)
      .sort(SORTS[req.query.sort] || SORTS.newest)
      .skip(pageSize * (page - 1))
      .limit(pageSize)
      .lean(),
  ]);

  res.json({ success: true, data: products, page, pages: Math.ceil(total / pageSize), total });
});

// @route GET /api/products/:id
const getProductById = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id).lean();
  if (!product) throw httpError(404, 'We could not find that product');

  const relatedProducts = await Product.find({ category: product.category, _id: { $ne: product._id } })
    .select(CARD_FIELDS)
    .sort(SORTS.popular)
    .limit(4)
    .lean();

  res.json({ success: true, data: { ...product, relatedProducts } });
});

const collection = (filter, sort) =>
  asyncHandler(async (req, res) => {
    const products = await Product.find(filter).select(CARD_FIELDS).sort(sort).limit(8).lean();
    res.json({ success: true, data: products });
  });

const getFeaturedProducts = collection({ isFeatured: true }, SORTS['rating-desc']);
const getBestsellerProducts = collection({ isBestSeller: true }, SORTS['rating-desc']);
const getNewArrivals = collection({ isNewArrival: true }, SORTS.newest);

// @route GET /api/products/category/:category
const getProductsByCategory = asyncHandler(async (req, res) => {
  const products = await Product.find({ category: req.params.category })
    .select(CARD_FIELDS)
    .sort(SORTS['rating-desc'])
    .limit(Math.min(Number(req.query.limit) || 10, 50))
    .lean();
  res.json({ success: true, data: products });
});

// Ratings only ever come from reviews, so admins cannot set them by hand
const editable = ({ reviews, rating, numReviews, _id, createdAt, ...fields }) => {
  // The type is optional. An empty choice clears it.
  if ('subCategory' in fields && !fields.subCategory) fields.subCategory = undefined;
  return fields;
};

// @route POST /api/products (admin)
const createProduct = asyncHandler(async (req, res) => {
  const product = await Product.create(editable(req.body));
  res.status(201).json({ success: true, data: product });
});

// @route PUT /api/products/:id (admin)
const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw httpError(404, 'We could not find that product');

  product.set(editable(req.body));
  await product.save();
  res.json({ success: true, data: product });
});

// @route DELETE /api/products/:id (admin)
const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw httpError(404, 'We could not find that product');

  await product.deleteOne();
  res.json({ success: true, message: 'Product deleted' });
});

// @route POST /api/products/:id/reviews
const createProductReview = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw httpError(404, 'We could not find that product');

  const rating = Number(req.body.rating);
  const comment = String(req.body.comment ?? '').trim();
  if (!(rating >= 1 && rating <= 5)) throw httpError(400, 'Choose a rating from 1 to 5 stars', { field: 'rating' });
  if (!comment) throw httpError(400, 'Write a few words about the product', { field: 'comment' });
  if (product.reviews.some((r) => r.user.equals(req.user._id))) {
    throw httpError(409, 'You have already reviewed this product');
  }

  product.reviews.push({ user: req.user._id, name: req.user.name, rating, comment });
  product.numReviews = product.reviews.length;
  product.rating = product.reviews.reduce((sum, r) => sum + r.rating, 0) / product.numReviews;
  await product.save();
  res.status(201).json({ success: true, message: 'Review posted' });
});

const groupBy = (field) =>
  asyncHandler(async (req, res) => {
    const data = await Product.aggregate([
      { $group: { _id: `$${field}`, count: { $sum: 1 }, image: { $first: '$image' } } },
      { $sort: { _id: 1 } },
    ]);
    res.json({ success: true, data });
  });

const getCategories = groupBy('category');
const getBrands = groupBy('brand');

module.exports = {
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
  getBrands,
};
