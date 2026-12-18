const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const { stripe, webhookSecret } = require('../config/stripe');
const { settle } = require('../utils/cardPayments');

// POST /api/stripe/webhook
// Stripe signs the exact bytes it sends, so this route reads the raw body and
// must be mounted before express.json().
router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !webhookSecret) return res.status(503).json({ message: 'Stripe webhooks are not set up' });

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], webhookSecret);
  } catch {
    return res.status(400).json({ message: 'Invalid signature' });
  }

  try {
    const object = event.data.object;
    if (event.type.startsWith('checkout.session.')) {
      await settle(object);
    } else if (event.type === 'charge.refunded' && object.refunded) {
      // Also covers refunds made by hand in the Stripe dashboard
      await Order.updateOne(
        { 'card.paymentIntentId': object.payment_intent, 'card.refundedAt': null },
        { $set: { 'card.refundedAt': new Date() } }
      );
    }
    res.json({ received: true });
  } catch (error) {
    console.error(`Stripe webhook ${event.type}: ${error.message}`);
    res.status(500).json({ message: 'Not processed' }); // Stripe sends it again later
  }
});

module.exports = router;
