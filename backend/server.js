const path = require('path');
// Load .env from this folder, whichever folder the server is started from
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('colors');

const fs = require('fs');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');
const publicCache = require('./utils/publicCache');
const { publicConfig: card } = require('./config/stripe');
const { watchUnpaidOrders } = require('./utils/cardPayments');
const { FREE_DELIVERY_FROM, DELIVERY_FEE } = require('./config/shipping');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing. Copy backend/.env.example to backend/.env and set it.'.red.bold);
  process.exit(1);
}

connectDB();

const app = express();
const uploads = path.join(__dirname, 'uploads');
fs.mkdirSync(uploads, { recursive: true });

// CLIENT_URL can hold several addresses, separated by commas
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:3000').split(',').map((url) => url.trim());

// Stripe needs the untouched body, so this comes before express.json()
app.use('/api/stripe/webhook', require('./routes/stripeWebhook'));

app.use(express.json());
app.use(cors({ origin: allowedOrigins, credentials: true, optionsSuccessStatus: 200 }));
app.use('/uploads', express.static(uploads));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/messages', require('./routes/messageRoutes'));
app.use('/api/upload', require('./routes/uploadRoutes'));

app.get('/api/config', publicCache(60), (req, res) => {
  res.json({ success: true, data: { freeDeliveryFrom: FREE_DELIVERY_FROM, deliveryFee: DELIVERY_FEE, card } });
});

// Roojiee AI reads this to learn how to cancel an order for the person who placed it
app.get('/api/openapi.json', (req, res) => res.json(require('./config/openapi.json')));

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'Server is running', timestamp: new Date().toISOString() });
});

app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Must come after the routes
app.use(errorHandler);

watchUnpaidOrders();

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`.yellow.bold);
});

process.on('unhandledRejection', (err) => {
  console.error(`Error: ${err.message}`.red);
  server.close(() => process.exit(1));
});
