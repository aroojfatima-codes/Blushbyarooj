// Everything that moves card money. Stripe is the only source of truth: an order
// becomes paid here, after Stripe confirms it, and never because a browser said so.
// Three triggers end in the same settle() function, so repeats are harmless:
//   1. the shopper returns from Stripe   2. the Stripe webhook   3. the timer below
const Order = require('../models/Order');
const Product = require('../models/Product');
const httpError = require('./httpError');
const { emailCustomer } = require('./orderEmails');
const { stripe, currency, toMinorUnits } = require('../config/stripe');

const HOLD_MINUTES = 35; // Stripe needs at least 30. The rest allows for a computer clock that is a little slow

const returnStock = (items) =>
  Promise.all(items.map((i) => Product.updateOne({ _id: i.product }, { $inc: { countInStock: i.qty } })));

const requireStripe = () => {
  if (!stripe) throw httpError(503, 'Card payment is not set up. Choose cash on delivery instead');
};

// Say what went wrong in plain words, and keep Stripe's own details in the log.
// While developing, the page shows Stripe's reason too, so problems are quick to find.
const explain = (error) => {
  if (error.type === 'StripeConnectionError') return 'The card payment service did not respond. Check the internet connection and try again';
  const message =
    error.type === 'StripeAuthenticationError' || error.type === 'StripePermissionError'
      ? "Stripe did not accept this shop's key, so card payment is not available"
      : 'Card payment is not available right now. Choose cash on delivery instead';
  return process.env.NODE_ENV === 'production' ? message : `${message}. Stripe said: ${error.message}`;
};

const callStripe = async (request) => {
  try {
    return await request();
  } catch (error) {
    console.error(`Stripe: ${error.type || 'error'} ${error.code || ''} ${error.message}`);
    throw httpError(502, explain(error));
  }
};

const awaitsPayment = (order) => order.paymentMethod === 'Card' && !order.isPaid && order.orderStatus === 'Pending';

const createCheckout = async (order, email) => {
  requireStripe();
  const price = (name, rupees) => ({ currency, unit_amount: toMinorUnits(rupees), product_data: { name } });
  const lines = order.orderItems.map((i) => ({ quantity: i.qty, price_data: price(i.name, i.price) }));
  if (order.shippingPrice > 0) lines.push({ quantity: 1, price_data: price('Delivery', order.shippingPrice) });

  const site = (process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/+$/, '');
  const metadata = { orderId: String(order._id) };
  const expiresAt = Math.floor(Date.now() / 1000) + HOLD_MINUTES * 60;

  const session = await callStripe(() =>
    stripe.checkout.sessions.create(
      {
        mode: 'payment',
        allowed_payment_method_types: ['card'],
        line_items: lines,
        customer_email: email,
        client_reference_id: metadata.orderId,
        metadata,
        payment_intent_data: { metadata, description: `Blush by Arooj order ${metadata.orderId.slice(-8).toUpperCase()}` },
        // Charge exactly what checkout showed, not a converted local amount
        adaptive_pricing: { enabled: false },
        expires_at: expiresAt,
        success_url: `${site}/order/${order._id}?payment=success`,
        cancel_url: `${site}/order/${order._id}?payment=cancelled`,
      },
      { idempotencyKey: `checkout-${order._id}` }
    )
  );

  order.card = {
    sessionId: session.id,
    amount: lines.reduce((sum, l) => sum + l.price_data.unit_amount * l.quantity, 0),
    currency,
    expiresAt: new Date(expiresAt * 1000),
  };
  await order.save();
  return session.url;
};

const refund = async (order) => {
  if (!order.card?.paymentIntentId || order.card.refundedAt) return;
  requireStripe();
  await callStripe(async () => {
    try {
      await stripe.refunds.create({ payment_intent: order.card.paymentIntentId }, { idempotencyKey: `refund-${order._id}` });
    } catch (error) {
      if (error.code !== 'charge_already_refunded') throw error;
    }
  });
  order.card.refundedAt = new Date();
  await Order.updateOne({ _id: order._id }, { $set: { 'card.refundedAt': order.card.refundedAt } });
};

// Cancels an order nobody paid for. The filter means only one caller can return the stock.
const releaseUnpaid = async (order) => {
  const { modifiedCount } = await Order.updateOne(
    { _id: order._id, orderStatus: 'Pending', isPaid: false, paymentMethod: 'Card' },
    { $set: { orderStatus: 'Cancelled' }, $push: { statusHistory: { status: 'Cancelled', at: new Date() } } }
  );
  if (modifiedCount) await returnStock(order.orderItems);
};

// Brings one order in line with its Stripe session. Safe to run any number of times.
const settle = async (session, { quiet } = {}) => {
  const order = await Order.findOne({ 'card.sessionId': session.id });
  if (!order) return null;

  if (session.payment_status === 'paid') {
    if (session.amount_total !== order.card.amount || session.currency !== order.card.currency) {
      console.error(`Stripe: session ${session.id} paid ${session.amount_total} ${session.currency}, expected ${order.card.amount} ${order.card.currency}`);
      throw httpError(409, 'The amount paid does not match this order. Contact us and we will sort it out');
    }
    const paymentIntentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
    const { modifiedCount } = await Order.updateOne(
      { _id: order._id, isPaid: false },
      { $set: { isPaid: true, paidAt: new Date(), paymentMethod: 'Card', 'card.paymentIntentId': paymentIntentId } }
    );
    const paid = await Order.findById(order._id);
    // Paid in the same moment it was cancelled: the money goes straight back
    if (paid.orderStatus === 'Cancelled') await refund(paid);
    // Only the call that changed the order sends the email, so repeats send nothing
    else if (modifiedCount && !quiet) emailCustomer(paid, 'confirmed');
    return paid;
  }

  if (session.status === 'expired') await releaseUnpaid(order);
  return Order.findById(order._id);
};

const getSession = async (order) => {
  requireStripe();
  return callStripe(() => stripe.checkout.sessions.retrieve(order.card.sessionId));
};

// Asks Stripe what happened, then updates the order
const refresh = async (order) => (order.card?.sessionId && !order.isPaid ? settle(await getSession(order)) : order);

// Closes the payment page, so an order being cancelled or switched to cash cannot also be paid by card
const closeCheckout = async (order) => {
  if (!order.card?.sessionId || order.isPaid) return order;
  const session = await getSession(order);
  if (session.status === 'open') {
    try {
      await stripe.checkout.sessions.expire(session.id);
      return order;
    } catch {
      return settle(await getSession(order), { quiet: true }); // It was paid or expired a moment ago
    }
  }
  return session.payment_status === 'paid' ? settle(session, { quiet: true }) : order;
};

// Catches payments where the shopper closed the tab and no webhook arrived,
// and puts stock back on sale when a payment is abandoned
const watchUnpaidOrders = () => {
  if (!stripe) return;
  const check = async () => {
    const overdue = await Order.find({ paymentMethod: 'Card', isPaid: false, orderStatus: 'Pending', 'card.expiresAt': { $lt: new Date() } }).limit(25);
    for (const order of overdue) {
      await refresh(order).catch((error) => console.error(`Payment check for ${order._id}: ${error.message}`));
    }
  };
  setInterval(() => check().catch((error) => console.error(`Payment check: ${error.message}`)), 60 * 1000).unref();
};

module.exports = { awaitsPayment, closeCheckout, createCheckout, getSession, refresh, refund, requireStripe, returnStock, settle, watchUnpaidOrders };
