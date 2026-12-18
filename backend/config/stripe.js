const Stripe = require('stripe');

const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = process.env;
const currency = (process.env.STRIPE_CURRENCY || 'usd').toLowerCase();
const pkrPerUnit = currency === 'pkr' ? 1 : Number(process.env.PKR_PER_USD);

// Card payment is optional. Without a key, or with settings that would charge
// the wrong amount, the shop offers cash on delivery only.
let stripe = null;
if (STRIPE_SECRET_KEY) {
  if (!['usd', 'pkr'].includes(currency) || !(pkrPerUnit > 0)) {
    console.error('Card payments are off: set STRIPE_CURRENCY to usd or pkr, and PKR_PER_USD to the exchange rate.');
  } else {
    stripe = new Stripe(STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 20000 });
    console.log(`Card payments are on (${/^(sk|rk)_live/.test(STRIPE_SECRET_KEY) ? 'LIVE' : 'test'} mode, ${currency.toUpperCase()})`);
  }
}

// Rupees to the smallest unit Stripe charges in: cents, or paisa.
// CartContext.js uses the same sum, so the shopper sees the exact charge first.
const toMinorUnits = (rupees) => Math.round((rupees * 100) / pkrPerUnit);

module.exports = {
  stripe,
  currency,
  toMinorUnits,
  webhookSecret: STRIPE_WEBHOOK_SECRET,
  publicConfig: {
    enabled: Boolean(stripe),
    currency,
    pkrPerUnit: stripe ? pkrPerUnit : null,
    testMode: !/^(sk|rk)_live/.test(STRIPE_SECRET_KEY || ''),
  },
};
