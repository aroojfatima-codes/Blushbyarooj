const nodemailer = require('nodemailer');

const { SMTP_HOST, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env;
const port = Number(process.env.SMTP_PORT) || 587;
const emailIsConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

const transport = emailIsConfigured
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: true, // Never send the password over an unencrypted connection
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 15000,
    })
  : null;

// Say at startup whether email works, instead of finding out from a customer
transport?.verify().then(
  () => console.log('Email is on'),
  (error) => console.error(`Email is not working: ${error.message}. Check the SMTP settings in backend/.env`)
);

const sendEmail = ({ to, subject, text, html, replyTo }) =>
  transport.sendMail({ from: EMAIL_FROM || SMTP_USER, to, subject, text, html, ...(replyTo ? { replyTo } : {}) });

module.exports = { sendEmail, emailIsConfigured };
