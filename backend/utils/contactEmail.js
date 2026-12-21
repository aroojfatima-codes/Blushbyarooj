// Emails the shop when someone uses the contact form. Replies go straight back to the sender.
const { sendEmail, emailIsConfigured } = require('./sendEmail');
const { layout } = require('./orderEmails');

const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Same inbox as the new-order alerts, falling back to the mailbox that sends the emails
const storeAddresses = () =>
  (process.env.ORDER_NOTIFICATION_EMAIL || process.env.SMTP_USER || '')
    .split(',')
    .map((address) => address.trim())
    .filter(Boolean);

const row = (label, value) =>
  `<tr><td style="padding:6px 0;font-weight:bold;">${escapeHtml(label)}</td><td style="padding:6px 0 6px 12px;">${escapeHtml(value)}</td></tr>`;

const emailContactMessage = async (message) => {
  const to = storeAddresses();
  if (!emailIsConfigured || !to.length) return;
  try {
    const { name, email, topic, orderNumber, message: body, createdAt } = message;
    const when = new Date(createdAt || Date.now()).toLocaleString('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Karachi',
    });
    const details = message.orderNumber ? ` (order ${message.orderNumber})` : '';

    await sendEmail({
      to: to.join(','),
      replyTo: email,
      subject: `Contact form: ${topic} - ${name}${details}`,
      text: [
        'New message from the contact form',
        `Name: ${name}`,
        `Email: ${email}`,
        `Topic: ${topic}`,
        ...(orderNumber ? [`Order number: ${orderNumber}`] : []),
        `Sent: ${when}`,
        '',
        body,
        '',
        `Reply to ${email}`,
      ].join('\n'),
      html: layout({
        title: 'New contact message',
        message: `${topic} from ${name} <${email}>.`,
        button: { url: `mailto:${email}`, label: `Reply to ${name}` },
        body: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #eadbe3;border-bottom:1px solid #eadbe3;margin-bottom:20px;">${row('Name', name)}${row('Email', email)}${row('Topic', topic)}${orderNumber ? row('Order number', orderNumber) : ''}${row('Sent', when)}</table>
<p style="margin:0 0 24px;white-space:pre-wrap;">${escapeHtml(body)}</p>`,
      }),
    });
  } catch (error) {
    console.error(`Contact email for message ${message._id} was not sent: ${error.message}`);
  }
};

module.exports = emailContactMessage;
