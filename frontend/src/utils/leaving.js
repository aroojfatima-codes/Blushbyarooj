// Remembers which order is being sent to Stripe right now. Kept in memory on purpose:
// browser history would still say so after the shopper presses Back.
export const leaving = { orderId: null };
