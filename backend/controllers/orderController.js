const asyncHandler = require('express-async-handler');
const Order = require('../models/Order');
const Product = require('../models/Product');
const httpError = require('../utils/httpError');
const { emailCustomer } = require('../utils/orderEmails');
const { deliveryFeeFor } = require('../config/shipping');
const { awaitsPayment, closeCheckout, createCheckout, getSession, refresh, refund, requireStripe, returnStock } = require('../utils/cardPayments');

const CAN_CANCEL = ['Pending', 'Processing'];
const FINAL = ['Delivered', 'Cancelled'];
const REQUIRED_ADDRESS = {
  fullName: 'the name of the person receiving the order',
  phone: 'a phone number for the courier',
  street: 'the street address',
  city: 'the city',
  state: 'the province',
  zipCode: 'the postal code',
};

const setStatus = (order, status) => {
  order.orderStatus = status;
  order.statusHistory.push({ status, at: new Date() });
  if (status === 'Delivered') {
    order.isDelivered = true;
    order.deliveredAt = new Date();
    if (order.paymentMethod === 'COD') {
      order.isPaid = true;
      order.paidAt = new Date();
    }
  }
};

const findOrder = async (id) => {
  const order = await Order.findById(id).populate('user', 'name email');
  if (!order) throw httpError(404, 'We could not find that order');
  return order;
};

// @route POST /api/orders
const addOrderItems = asyncHandler(async (req, res) => {
  const { orderItems } = req.body;
  // The shopper can send order emails to a different address than the one they sign in with
  const shippingAddress = { ...req.body.shippingAddress };
  shippingAddress.email = String(shippingAddress.email || req.user.email).trim().toLowerCase();
  const paymentMethod = req.body.paymentMethod === 'Card' ? 'Card' : 'COD';
  if (paymentMethod === 'Card') requireStripe();
  if (!Array.isArray(orderItems) || !orderItems.length) throw httpError(400, 'Your cart is empty');

  for (const [field, label] of Object.entries(REQUIRED_ADDRESS)) {
    if (!String(shippingAddress[field] ?? '').trim()) throw httpError(400, `Please add ${label}`, { field });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(shippingAddress.email)) {
    throw httpError(400, 'Use the format name@example.com', { field: 'email' });
  }

  // Names and prices come from the database. The browser only says what and how many.
  const reserved = [];
  let order;
  try {
    for (const { product: id, qty } of orderItems) {
      const quantity = Number(qty);
      if (!Number.isInteger(quantity) || quantity < 1) throw httpError(400, 'Each item needs a quantity of 1 or more');

      // Check and take stock in one step, so two shoppers cannot buy the same last item
      const product = await Product.findOneAndUpdate(
        { _id: id, countInStock: { $gte: quantity } },
        { $inc: { countInStock: -quantity } }
      );
      if (!product) {
        const current = await Product.findById(id);
        if (!current) throw httpError(409, 'An item in your cart is no longer sold. Remove it to continue');
        throw httpError(
          409,
          current.countInStock
            ? `Only ${current.countInStock} of ${current.title} left. Lower the quantity to continue`
            : `${current.title} just sold out. Remove it to continue`
        );
      }
      reserved.push({ product: product._id, name: product.title, image: product.image, price: product.price, qty: quantity });
    }

    const itemsPrice = reserved.reduce((sum, i) => sum + i.price * i.qty, 0);
    order = await Order.create({
      user: req.user._id,
      orderItems: reserved,
      shippingAddress,
      paymentMethod,
      taxPrice: 0,
      shippingPrice: deliveryFeeFor(itemsPrice),
      statusHistory: [{ status: 'Pending' }],
    });
    // A card order is saved first, then paid on Stripe's own page
    const checkoutUrl = paymentMethod === 'Card' ? await createCheckout(order, shippingAddress.email) : undefined;
    res.status(201).json({ success: true, data: order, checkoutUrl });
    // Card orders are confirmed by email once Stripe says they are paid
    if (paymentMethod === 'COD') emailCustomer(order, 'confirmed');
  } catch (error) {
    if (order) await order.deleteOne();
    await returnStock(reserved);
    throw error;
  }
});

// @route GET /api/orders/:id
const getOrderById = asyncHandler(async (req, res) => {
  const order = await findOrder(req.params.id);
  if (!req.user.isAdmin && !order.user?._id.equals(req.user._id)) {
    throw httpError(404, 'We could not find that order');
  }
  res.json({ success: true, data: order });
});

const findMyOrder = async (req) => {
  const order = await findOrder(req.params.id);
  if (!order.user?._id.equals(req.user._id)) throw httpError(404, 'We could not find that order');
  return order;
};

// Closes any open card payment, sends back money already paid, then returns the stock
const cancelOrder = async (order) => {
  const latest = await closeCheckout(order);
  if (latest.orderStatus === 'Cancelled') return;
  if (latest.isPaid) await refund(latest);
  const { modifiedCount } = await Order.updateOne(
    { _id: order._id, orderStatus: latest.orderStatus },
    { $set: { orderStatus: 'Cancelled' }, $push: { statusHistory: { status: 'Cancelled', at: new Date() } } }
  );
  if (modifiedCount) {
    await returnStock(order.orderItems);
    emailCustomer(await Order.findById(order._id), 'Cancelled');
  }
};

// @route POST /api/orders/:id/checkout  (go back to Stripe for an order not paid yet)
const payForOrder = asyncHandler(async (req, res) => {
  const order = await findMyOrder(req);
  if (awaitsPayment(order)) {
    const session = await getSession(order);
    if (session.status === 'open') return res.json({ success: true, checkoutUrl: session.url });
    await refresh(order);
  }
  res.json({ success: true, data: await findOrder(req.params.id) });
});

// @route POST /api/orders/:id/confirm-payment  (the shopper has returned from Stripe)
const confirmPayment = asyncHandler(async (req, res) => {
  await refresh(await findMyOrder(req));
  res.json({ success: true, data: await findOrder(req.params.id) });
});

// @route PUT /api/orders/:id/pay-on-delivery
const switchToCash = asyncHandler(async (req, res) => {
  const order = await findMyOrder(req);
  if (!awaitsPayment(order)) throw httpError(409, 'This order is no longer waiting for a card payment');
  const latest = await closeCheckout(order);
  if (latest.isPaid) {
    emailCustomer(latest, 'confirmed');
    throw httpError(409, 'Your card payment has just gone through, so there is nothing more to pay');
  }
  await Order.updateOne({ _id: order._id, isPaid: false, orderStatus: 'Pending' }, { $set: { paymentMethod: 'COD' }, $unset: { card: 1 } });
  const updated = await findOrder(req.params.id);
  res.json({ success: true, data: updated });
  emailCustomer(updated, 'confirmed');
});

// @route PUT /api/orders/:id/cancel (the shopper who placed it)
const cancelMyOrder = asyncHandler(async (req, res) => {
  const order = await findMyOrder(req);
  if (!CAN_CANCEL.includes(order.orderStatus)) {
    throw httpError(409, `This order is already ${order.orderStatus.toLowerCase()}, so it cannot be cancelled here`);
  }
  await cancelOrder(order);
  res.json({ success: true, data: await findOrder(req.params.id) });
});

// @route PUT /api/orders/:id/pay (admin)
const updateOrderToPaid = asyncHandler(async (req, res) => {
  const order = await findOrder(req.params.id);
  if (order.paymentMethod === 'Card') throw httpError(409, 'Card payments are confirmed by Stripe, not by hand');
  order.isPaid = true;
  order.paidAt = new Date();
  await order.save();
  res.json({ success: true, data: order });
});

const changeStatus = async (req, res, status) => {
  const order = await findOrder(req.params.id);
  if (!Order.schema.path('orderStatus').enumValues.includes(status)) throw httpError(400, 'That is not an order status');
  if (order.orderStatus === status) return res.json({ success: true, data: order });
  if (FINAL.includes(order.orderStatus)) {
    throw httpError(409, `A ${order.orderStatus.toLowerCase()} order cannot be changed`);
  }
  if (status === 'Cancelled') {
    await cancelOrder(order);
    return res.json({ success: true, data: await findOrder(req.params.id) });
  }
  if (awaitsPayment(order)) throw httpError(409, 'This order has not been paid yet, so it cannot move on');
  setStatus(order, status);
  await order.save();
  res.json({ success: true, data: order });
  emailCustomer(order, status);
};

// @route PUT /api/orders/:id/status (admin)
const updateOrderStatus = asyncHandler((req, res) => changeStatus(req, res, req.body.status));
// @route PUT /api/orders/:id/deliver (admin)
const updateOrderToDelivered = asyncHandler((req, res) => changeStatus(req, res, 'Delivered'));

// @route GET /api/orders/myorders
const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ success: true, data: orders });
});

// @route GET /api/orders (admin)
const getOrders = asyncHandler(async (req, res) => {
  const pageSize = 10;
  const page = Math.max(Number(req.query.pageNumber) || 1, 1);
  const query = req.query.status ? { orderStatus: String(req.query.status) } : {};

  const [total, orders] = await Promise.all([
    Order.countDocuments(query),
    Order.find(query)
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .skip(pageSize * (page - 1))
      .limit(pageSize),
  ]);
  res.json({ success: true, data: orders, page, pages: Math.ceil(total / pageSize), total });
});

// @route DELETE /api/orders/:id (admin)
const deleteOrder = asyncHandler(async (req, res) => {
  const order = await findOrder(req.params.id);
  if (!FINAL.includes(order.orderStatus)) await cancelOrder(order);
  await order.deleteOne();
  res.json({ success: true, message: 'Order deleted' });
});

// @route GET /api/orders/stats (admin)
const getOrderStats = asyncHandler(async (req, res) => {
  // Unpaid card orders are not sales yet. They are counted on their own.
  const unpaid = { paymentMethod: 'Card', isPaid: false, orderStatus: 'Pending' };
  const [byStatus, lowStock, totalProducts, awaitingPayment] = await Promise.all([
    Order.aggregate([{ $match: { $nor: [unpaid] } }, { $group: { _id: '$orderStatus', count: { $sum: 1 }, total: { $sum: '$totalPrice' } } }]),
    Product.find({ countInStock: { $lte: 5 } }).select('title image countInStock').sort({ countInStock: 1 }).limit(8),
    Product.countDocuments(),
    Order.countDocuments(unpaid),
  ]);

  res.json({
    success: true,
    data: {
      awaitingPayment,
      totalOrders: byStatus.reduce((sum, s) => sum + s.count, 0),
      // Cancelled orders earned nothing
      totalRevenue: byStatus.filter((s) => s._id !== 'Cancelled').reduce((sum, s) => sum + s.total, 0),
      ordersByStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
      totalProducts,
      lowStock,
    },
  });
});

module.exports = {
  addOrderItems,
  getOrderById,
  payForOrder,
  confirmPayment,
  switchToCash,
  cancelMyOrder,
  updateOrderToPaid,
  updateOrderToDelivered,
  updateOrderStatus,
  getMyOrders,
  getOrders,
  deleteOrder,
  getOrderStats,
};
