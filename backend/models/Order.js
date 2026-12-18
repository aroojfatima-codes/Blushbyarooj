const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: 'User'
  },
  orderItems: [
    {
      name: {
        type: String,
        required: true
      },
      qty: {
        type: Number,
        required: true,
        min: [1, 'Quantity cannot be less than 1']
      },
      image: {
        type: String,
        required: true
      },
      price: {
        type: Number,
        required: true,
        min: [0, 'Price must be positive']
      },
      product: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: 'Product'
      }
    }
  ],
  shippingAddress: {
    fullName: String,
    phone: String,
    email: String, // where order emails go
    street: {
      type: String,
      required: true
    },
    city: {
      type: String,
      required: true
    },
    state: {
      type: String,
      required: true
    },
    zipCode: {
      type: String,
      required: true
    },
    country: {
      type: String,
      required: true,
      default: 'Pakistan'
    }
  },
  paymentMethod: {
    type: String,
    required: true,
    enum: ['COD', 'Card', 'JazzCash', 'EasyPaisa'],
    default: 'COD'
  },
  paymentResult: {
    id: String,
    status: String,
    update_time: String,
    email_address: String
  },
  // Only for card orders. Card numbers never reach this server, Stripe keeps them
  card: {
    sessionId: String,
    paymentIntentId: String,
    amount: Number, // in the smallest unit, such as cents
    currency: String,
    expiresAt: Date,
    refundedAt: Date
  },
  taxPrice: {
    type: Number,
    required: true,
    default: 0.0,
    min: 0
  },
  shippingPrice: {
    type: Number,
    required: true,
    default: 0.0,
    min: 0
  },
  totalPrice: {
    type: Number,
    required: true,
    default: 0.0,
    min: 0
  },
  isPaid: {
    type: Boolean,
    required: true,
    default: false
  },
  paidAt: {
    type: Date
  },
  isDelivered: {
    type: Boolean,
    required: true,
    default: false
  },
  deliveredAt: {
    type: Date
  },
  orderStatus: {
    type: String,
    required: true,
    enum: ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'],
    default: 'Pending'
  },
  statusHistory: [
    {
      _id: false,
      status: String,
      at: { type: Date, default: Date.now }
    }
  ],
  trackingNumber: {
    type: String
  }
}, {
  timestamps: true,
  // Stripe's ids are for the server. Browsers only need the amount and the dates
  toJSON: {
    transform: (doc, json) => {
      if (json.card) {
        delete json.card.sessionId;
        delete json.card.paymentIntentId;
      }
      return json;
    }
  }
});

// Calculate total price before saving
orderSchema.pre('save', function(next) {
  this.totalPrice = this.orderItems.reduce(
    (acc, item) => acc + item.price * item.qty,
    0
  ) + this.taxPrice + this.shippingPrice;
  next();
});

orderSchema.index({ 'card.sessionId': 1 }, { sparse: true });

module.exports = mongoose.model('Order', orderSchema);