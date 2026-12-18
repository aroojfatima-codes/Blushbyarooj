# Blush by Arooj

A skincare shop built with React, Express and MongoDB.

## Run it

You need [Node.js 20+](https://nodejs.org) and MongoDB, either [installed locally](https://www.mongodb.com/try/download/community) or a free [Atlas](https://www.mongodb.com/atlas) database.

```bash
npm install            # in this folder
npm run install-all    # backend, frontend and Roojiee AI packages
npm run seed           # demo products and the admin account
npm run dev            # starts all three
```

Open http://localhost:3000. The admin email and password are `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`. Sign in with them, then open **Manage store** from the account menu.

`npm run seed` never touches products you already have. To replace them with the demo set, run `npm run seed -- --replace` inside `backend`.

## Settings

`.env` files are not uploaded to GitHub. On a new computer, copy each `.env.example` to `.env` and fill it in.

| File | Setting | Needed? |
|---|---|---|
| `backend/.env` | `MONGODB_URI` | Yes. Paste your Atlas link here if you do not use a local database |
| `backend/.env` | `JWT_SECRET` | Yes. Any long random text |
| `backend/.env` | `STRIPE_*`, `PKR_PER_USD` | Only for card payments. Without a key, the shop offers cash on delivery |
| `backend/.env` | `FIREBASE_PROJECT_ID` | Only for Google sign-in. No private key is needed |
| `backend/.env` | `SMTP_*`, `EMAIL_FROM`, `ORDER_NOTIFICATION_EMAIL` | Only for emails. Without it, no order emails are sent and the password reset link is printed in the backend terminal. New-order alerts and contact form messages go to `ORDER_NOTIFICATION_EMAIL` (defaults to `SMTP_USER`) |
| `backend/.env` | `CLOUDINARY_*` | Only for cloud images. Without it, uploads are saved in `backend/uploads` |
| `frontend/.env` | `REACT_APP_API_URL` | Yes. The backend address, ending in `/api` |
| `frontend/.env` | `REACT_APP_AI_URL` | Only for the chat. The address of Roojiee AI |
| `roojiee-ai/.env` | `GROQ_API_KEY` | Only for the chat |
| `frontend/.env` | `REACT_APP_FIREBASE_*` | Only for Google sign-in. The button is hidden until these are set |

## Roojiee AI

The chat button on every page. It needs a key from [Groq](https://console.groq.com/keys) in `roojiee-ai/.env`. Without one, the shop works as before and the chat says that it is not set up. Setup, permissions, security and tests are in [roojiee-ai/README.md](roojiee-ai/README.md).

## Card payments

Shoppers pay on Stripe's own page, so card numbers never reach this project.

**Try it.** With test keys, choose **Card** at checkout and use one of these numbers, with any future date and any CVC:

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | Paid |
| `4000 0000 0000 0002` | Declined |
| `4000 0025 0000 3155` | Asks for 3-D Secure |

**How an order becomes paid.** The server asks Stripe when the shopper returns, when a webhook arrives, and every minute for orders past their payment time. A browser can never mark an order as paid.

**Currency.** Prices are in rupees. With `STRIPE_CURRENCY=usd`, they are converted at `PKR_PER_USD`, so update that number when the rate moves. `STRIPE_CURRENCY=pkr` charges rupees with no conversion.

**Webhook.** Not needed to test on your computer. To try it, install the [Stripe CLI](https://docs.stripe.com/stripe-cli), run the command below, put the `whsec_` secret it prints in `STRIPE_WEBHOOK_SECRET` and restart the backend.

```bash
stripe listen --forward-to localhost:5000/api/stripe/webhook
```

On a live site, add `https://YOUR-BACKEND/api/stripe/webhook` under Webhooks in the Stripe dashboard. Choose these events, then use that endpoint's own secret: `checkout.session.completed`, `checkout.session.expired`, `charge.refunded`.

**Refunds.** Cancelling a paid order refunds it automatically.

## Google sign-in

It uses the Firebase project `blush-by-arooj`. Only Authentication is used: accounts and orders stay in MongoDB, so Firestore is not needed. To allow another web address, add it in the Firebase console under Authentication > Settings > Authorized domains.

## Emails to customers

| When | Email |
|---|---|
| A cash order is placed, or a card payment succeeds | We have your order |
| You change the status to Shipped | Your order is on its way |
| You change the status to Delivered | Your order was delivered |
| An order is cancelled | Your order was cancelled, with the refund amount if it was paid by card |

Emails go to the address in the **Email** box at checkout. It starts with the customer's account email, and they can change it.

When the backend starts, it prints `Email is on`, or the reason email is not working. If sending fails, the order still goes through and the reason is printed in the terminal. The wording is in `backend/utils/orderEmails.js`.

## Put it online at blushby.arooj.dev

| Where | Set it to |
|---|---|
| Frontend host | `https://blushby.arooj.dev` |
| Backend host | `https://blushby-api.arooj.dev` |
| `CLIENT_URL` on the backend host | `https://blushby.arooj.dev` |
| `REACT_APP_API_URL` on the frontend host | `https://blushby-api.arooj.dev/api`, then build again |
| Stripe webhook | `https://blushby-api.arooj.dev/api/stripe/webhook` |

Keep the `.env` files on your own computer set to `localhost`.

## Where to change things

| To change | Edit |
|---|---|
| Shop name, phone, email, address, opening hours, return days | `frontend/src/utils/constants.js` |
| Delivery price and free delivery limit | `backend/config/shipping.js` |
| Colours, light and dark | `frontend/src/styles/index.css` |
| The five routine steps | `frontend/src/utils/routine.js` |
| The staircase and the daily routine | `frontend/src/components/Routine/` |
| Help answers | `frontend/src/pages/Help.js` |
| Demo products | `backend/scripts/sampleProducts.js` |

## Tests

```bash
cd frontend && npm test
```

See [HCI_HEURISTICS.md](HCI_HEURISTICS.md) for how the interface applies each usability heuristic.
