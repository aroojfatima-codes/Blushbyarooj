const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  comment: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const productSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please add product title'],
    trim: true,
    maxlength: [100, 'Title cannot be more than 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Please add product description'],
    maxlength: [2000, 'Description cannot be more than 2000 characters']
  },
  price: {
    type: Number,
    required: [true, 'Please add product price'],
    min: [0, 'Price must be positive']
  },
  originalPrice: {
    type: Number,
    min: [0, 'Original price must be positive'],
    default: null
  },
  image: {
    type: String,
    required: [true, 'Please add a product image']
  },
  imageGallery: [{
    type: String
  }],
  category: {
    type: String,
    required: [true, 'Please add product category'],
    enum: [
      'Face Care', 
      'Body Care', 
      'Hair Care', 
      'Skin Care', 
      'Sun Care',
      'Makeup',
      'Fragrance',
      'Men\'s Grooming',
      'Bath & Shower',
      'Gift Sets'
    ]
  },
  subCategory: {
    type: String,
    enum: [
      'Moisturizers',
      'Cleansers',
      'Serums',
      'Toners',
      'Face Masks',
      'Exfoliators',
      'Eye Care',
      'Lip Care',
      'Sunscreen',
      'Anti-Aging',
      'Acne Treatment',
      'Brightening',
      'Body Lotion',
      'Body Wash',
      'Hand Cream',
      'Foot Care',
      'Shampoo',
      'Conditioner',
      'Hair Mask',
      'Hair Oil',
      'Styling Products'
    ]
  },
  brand: {
    type: String,
    required: [true, 'Please add brand name'],
    trim: true
  },
 skinType: [{
  type: String,
  enum: ['All', 'Normal', 'Dry', 'Oily', 'Combination', 'Sensitive', 'Acne-prone']
}],
  ingredients: [{
    type: String
  }],
  benefits: [{
    type: String
  }],
  howToUse: {
    type: String,
    maxlength: [1000, 'How to use cannot be more than 1000 characters']
  },
  countInStock: {
    type: Number,
    required: [true, 'Please add stock count'],
    min: [0, 'Stock cannot be negative'],
    default: 0
  },
  rating: {
    type: Number,
    min: [0, 'Rating must be at least 0'],
    max: [5, 'Rating cannot be more than 5'],
    default: 0
  },
  numReviews: {
    type: Number,
    default: 0
  },
  reviews: [reviewSchema],
  isFeatured: {
    type: Boolean,
    default: false
  },
  isBestSeller: {
    type: Boolean,
    default: false
  },
  isNewArrival: {
    type: Boolean,
    default: false
  },
  discountPercentage: {
    type: Number,
    min: 0,
    max: 100,
    default: 0
  },
  sizes: [{
    size: String,
    price: Number,
    inStock: Boolean
  }],
  weight: {
    type: String
  },
  volume: {
    type: String
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Index for search functionality
productSchema.index({ 
  title: 'text', 
  description: 'text', 
  brand: 'text',
  category: 'text',
  subCategory: 'text',
  benefits: 'text'
});

// Indexes for the shop's sort orders and category pages
productSchema.index({ createdAt: -1 });
productSchema.index({ price: 1 });
productSchema.index({ rating: -1, numReviews: -1 });
productSchema.index({ category: 1, rating: -1 });

module.exports = mongoose.model('Product', productSchema);