// Emails a customer gets about an order. They go out in the background: a slow or
// broken mail server must never stop an order from being placed.
const User = require('../models/User');
const { sendEmail, emailIsConfigured } = require('./sendEmail');

const rupees = (amount) => `Rs ${Math.round(amount).toLocaleString('en-PK')}`;
const charge = ({ amount, currency }) => (currency === 'pkr' ? rupees(amount / 100) : `US$${(amount / 100).toFixed(2)}`);
const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const site = () => (process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim().replace(/\/+$/, '');

const date = (value) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' });
const dateTime = (value) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi',
  });
const payment = (o) => {
  if (o.card?.refundedAt) return 'Card, refunded';
  if (o.paymentMethod === 'Card') return o.isPaid ? `Card, ${charge(o.card)} paid` : 'Card, not paid';
  return o.isPaid ? 'Cash, paid' : 'Cash on delivery';
};

const CONTENT = {
  confirmed: (o) => ({
    subject: 'We have your order',
    title: 'Thank you. We have your order',
    message: o.isPaid
      ? `We received your card payment of ${charge(o.card)}. Your order should arrive in 3 to 5 working days.`
      : `It should arrive in 3 to 5 working days. Please have ${rupees(o.totalPrice)} in cash ready for the courier.`,
  }),
  Shipped: (o) => ({
    subject: 'Your order is on its way',
    title: 'Your order is on its way',
    message: `The courier will call ${o.shippingAddress.phone || 'you'} before arriving.${o.isPaid ? '' : ` Please have ${rupees(o.totalPrice)} in cash ready.`}`,
  }),
  Delivered: () => ({
    subject: 'Your order was delivered',
    title: 'Your order was delivered',
    message: 'We hope you love it. If anything is wrong, reply to this email within 7 days.',
  }),
  Cancelled: (o) => ({
    subject: 'Your order was cancelled',
    title: 'Your order was cancelled',
    message: o.card?.refundedAt
      ? `We refunded ${charge(o.card)} to your card. Banks usually show it in 5 to 10 days.`
      : 'You have nothing to pay.',
  }),
};

// Tables and inline styles, because that is what email apps understand
const layout = ({ title, message, body = '', button }) => `<!DOCTYPE html>
<html lang="en"><body style="margin:0;padding:0;background:#fbf3f6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf3f6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;font-family:Arial,Helvetica,sans-serif;color:#2a1020;font-size:16px;line-height:1.5;">
<tr><td style="background:#b81d5b;border-radius:16px 16px 0 0;padding:20px 28px;font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#ffffff;">Blush by Arooj</td></tr>
<tr><td style="padding:28px;">
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;line-height:1.25;">${escapeHtml(title)}</h1>
<p style="margin:0 0 20px;">${escapeHtml(message)}</p>
${body}
<a href="${escapeHtml(button.url)}" style="display:inline-block;background:#b81d5b;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:12px;">${escapeHtml(button.label)}</a>
</td></tr>
<tr><td style="border-top:1px solid #eadbe3;padding:16px 28px;font-size:14px;color:#684c5b;">Questions? Reply to this email and we will help.</td></tr>
</table></td></tr></table></body></html>`;

const row = (label, value, bold) =>
  `<tr><td style="padding:6px 0;${bold ? 'font-weight:bold;' : ''}">${escapeHtml(label)}</td><td align="right" style="padding:6px 0 6px 12px;white-space:nowrap;${bold ? 'font-weight:bold;' : ''}">${escapeHtml(value)}</td></tr>`;

const build = (order, kind, name) => {
  const { subject, title, message } = CONTENT[kind](order);
  const number = String(order._id).slice(-8).toUpperCase();
  const url = `${site()}/order/${order._id}`;
  const a = order.shippingAddress;
  const items = order.orderItems.map((i) => [`${i.qty} x ${i.name}`, rupees(i.price * i.qty)]);
  const delivery = order.shippingPrice ? rupees(order.shippingPrice) : 'Free';
  const facts = [['Placed on', date(order.createdAt)], ['Payment', payment(order)]];
  const address = [a.fullName, a.phone, a.street, `${a.city} ${a.zipCode}, ${a.state}`].filter(Boolean);
  const hello = `Hello ${name}. ${message}`;

  return {
    subject: `${subject} (${number})`,
    text: [title, '', hello, '', `Order ${number}`, ...facts.map(([l, v]) => `${l}: ${v}`), '', ...items.map(([l, v]) => `${l}: ${v}`), `Delivery: ${delivery}`, `Total: ${rupees(order.totalPrice)}`, '', 'Deliver to:', ...address, '', `View your order: ${url}`].join('\n'),
    html: layout({
      title,
      message: hello,
      button: { url, label: 'View your order' },
      body: `<p style="margin:0 0 4px;font-weight:bold;">Order ${number}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:12px;color:#684c5b;">${facts.map(([l, v]) => row(l, v)).join('')}</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eadbe3;border-bottom:1px solid #eadbe3;margin-bottom:20px;">${items.map(([l, v]) => row(l, v)).join('')}${row('Delivery', delivery)}${row('Total', rupees(order.totalPrice), true)}</table>
<p style="margin:0 0 24px;"><strong>Deliver to</strong><br>${address.map(escapeHtml).join('<br>')}</p>`,
    }),
  };
};

// Where the shop itself gets told about new orders. Falls back to the mailbox that sends the emails.
const storeAddresses = () =>
  (process.env.ORDER_NOTIFICATION_EMAIL || process.env.SMTP_USER || '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);

const buildStore = (order, user) => {
  const number = String(order._id).slice(-8).toUpperCase();
  const a = order.shippingAddress;
  const items = order.orderItems.map((i) => [`${i.qty} x ${i.name}`, rupees(i.price * i.qty)]);
  const delivery = order.shippingPrice ? rupees(order.shippingPrice) : 'Free';
  const address = [a.fullName, a.phone, a.street, `${a.city} ${a.zipCode}, ${a.state}`].filter(Boolean);
  const customerEmail = a.email || user?.email || '';
  const customer = user ? (customerEmail ? `${user.name} <${customerEmail}>` : user.name) : a.fullName || customerEmail;
  const url = `${site()}/admin`;

  return {
    subject: `New order ${number} - ${rupees(order.totalPrice)}`,
    text: [
      `New order ${number}`,
      `Placed: ${dateTime(order.createdAt)}`,
      `Customer: ${customer}`,
      `Phone: ${a.phone}`,
      `Payment: ${payment(order)}`,
      '',
      ...items.map(([l, v]) => `${l}: ${v}`),
      `Delivery: ${delivery}`,
      `Total: ${rupees(order.totalPrice)}`,
      '',
      'Deliver to:',
      ...address,
      '',
      `Open the admin panel: ${url}`,
    ].join('\n'),
    html: layout({
      title: 'New order',
      message: `Order ${number} came in. Customer: ${customer}.`,
      button: { url, label: 'Open the admin panel' },
      body: `<p style="margin:0 0 4px;font-weight:bold;">Order ${number}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eadbe3;border-bottom:1px solid #eadbe3;margin-bottom:20px;">${row('Placed', dateTime(order.createdAt))}${row('Customer', customer)}${row('Phone', a.phone || '-')}${row('Payment', payment(order))}${items.map(([l, v]) => row(l, v)).join('')}${row('Delivery', delivery)}${row('Total', rupees(order.totalPrice), true)}</table>
<p style="margin:0 0 24px;"><strong>Deliver to</strong><br>${address.map(escapeHtml).join('<br>')}</p>`,
    }),
  };
};

const emailStore = async (order, user) => {
  const to = storeAddresses();
  if (!emailIsConfigured || !to.length) return;
  try {
    await sendEmail({ to: to.join(','), ...buildStore(order, user) });
  } catch (error) {
    console.error(`Store email for order ${order._id} was not sent: ${error.message}`);
  }
};

// kind: 'confirmed', 'Shipped', 'Delivered' or 'Cancelled'. Other updates send nothing.
const emailCustomer = async (order, kind) => {
  if (!emailIsConfigured || !CONTENT[kind]) return;
  try {
    const user = await User.findById(order.user?._id || order.user);
    // Tell the store first, without waiting, so a bad customer email cannot stop the alert
    if (kind === 'confirmed') emailStore(order, user);
    const to = order.shippingAddress.email || user?.email;
    const name = (order.shippingAddress.fullName || user?.name || 'there').split(' ')[0];
    if (to) await sendEmail({ to, ...build(order, kind, name) });
  } catch (error) {
    console.error(`Email "${kind}" for order ${order._id} was not sent: ${error.message}`);
  }
};

module.exports = { emailCustomer, layout };
