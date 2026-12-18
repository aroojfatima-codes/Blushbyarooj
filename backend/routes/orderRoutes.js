const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/orderController');
const { protect, admin } = require('../middleware/auth');

router.route('/')
  .post(protect, addOrderItems)
  .get(protect, admin, getOrders);

router.get('/myorders', protect, getMyOrders);
router.get('/stats', protect, admin, getOrderStats);

router.route('/:id')
  .get(protect, getOrderById)
  .delete(protect, admin, deleteOrder);

router.post('/:id/checkout', protect, payForOrder);
router.post('/:id/confirm-payment', protect, confirmPayment);
router.put('/:id/pay-on-delivery', protect, switchToCash);
router.put('/:id/cancel', protect, cancelMyOrder);
router.put('/:id/pay', protect, admin, updateOrderToPaid);
router.put('/:id/deliver', protect, admin, updateOrderToDelivered);
router.put('/:id/status', protect, admin, updateOrderStatus);

module.exports = router;