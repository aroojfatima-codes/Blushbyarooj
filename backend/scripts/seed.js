// npm run seed                -> adds the demo products and the admin account
// npm run seed -- --replace   -> deletes every existing product first
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Product = require('../models/Product');
const User = require('../models/User');
const products = require('./sampleProducts');

const replace = process.argv.includes('--replace');
const DAY = 24 * 60 * 60 * 1000;

// Demo reviews are labelled as samples, so nobody mistakes them for real customers
const withSampleReviews = ({ demoRatings = [], ...product }) => ({
  ...product,
  reviews: demoRatings.map((rating, i) => ({
    user: new mongoose.Types.ObjectId(),
    name: `Demo shopper ${i + 1}`,
    rating,
    comment: 'Sample review added with the demo data.',
    createdAt: new Date(Date.now() - (i + 2) * 9 * DAY),
  })),
  numReviews: demoRatings.length,
  rating: demoRatings.length ? demoRatings.reduce((a, b) => a + b, 0) / demoRatings.length : 0,
});

const seedProducts = async () => {
  const existing = await Product.countDocuments();
  if (existing && !replace) {
    console.log(`Products: left your ${existing} products alone. Run "npm run seed -- --replace" to swap them for the demo set.`);
    return;
  }
  if (existing) await Product.deleteMany({});
  await Product.insertMany(products.map(withSampleReviews));
  console.log(`Products: added ${products.length}.`);
};

const seedAdmin = async () => {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.log('Admin: skipped. Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first.');
    return;
  }
  const email = ADMIN_EMAIL.toLowerCase();
  const user = (await User.findOne({ email })) || new User({ email, name: 'Store Admin' });
  // The model hashes the password on save. Hashing it here as well made login impossible.
  user.password = ADMIN_PASSWORD;
  user.isAdmin = true;
  await user.save();
  console.log(`Admin: ${email} is ready. The password is the one in backend/.env.`);
};

(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    await seedProducts();
    await seedAdmin();
  } catch (error) {
    console.error(`Seeding failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
