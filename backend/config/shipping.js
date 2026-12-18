// The one place delivery pricing is defined. The frontend reads it from
// GET /api/config, so the cart and the saved order can never disagree.
const FREE_DELIVERY_FROM = 2500;
const DELIVERY_FEE = 200;

const deliveryFeeFor = (itemsPrice) => (itemsPrice >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE);

module.exports = { FREE_DELIVERY_FROM, DELIVERY_FEE, deliveryFeeFor };
