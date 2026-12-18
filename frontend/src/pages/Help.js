import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { FiChevronDown, FiSearch } from 'react-icons/fi';
import { useCart } from '../context/CartContext';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatPrice } from '../utils/helpers';
import { STORE } from '../utils/constants';
import Button from '../components/UI/Button';

// Edit the answers here. Delivery prices come from the backend, so they are always right.
const topics = ({ fee, free, card }) => [
  ['orders', 'Orders', [
    ['How do I track my order?', 'Open My orders and choose the order. You can see whether it is being packed, on its way or delivered, and when each step happened.'],
    ['Can I change or cancel an order?', 'You can cancel from the order page until it ships. To change something, cancel it, then choose “Buy these again” and edit your cart.'],
    ['Do I need an account?', 'Not to browse, fill a cart or save a wishlist. You need one to place an order, so you can track it.'],
  ]],
  ['delivery', 'Delivery', [
    ['How much is delivery?', `${formatPrice(fee)}, or free when your items come to ${formatPrice(free)} or more. Your cart shows how close you are.`],
    ['How long does it take?', `${STORE.deliveryTime}, anywhere in Pakistan. The courier calls your mobile number before arriving.`],
  ]],
  ['payment', 'Payment', [
    ...(card.enabled
      ? [
          ['How do I pay?', 'Choose at checkout: pay by card online, or pay the courier in cash when the parcel arrives.'],
          ['Is it safe to pay by card?', 'Yes. You enter your card on a page run by Stripe, a payment company. We never see or store the number.'],
          ...(card.currency === 'usd' ? [['Why is my card charged in dollars?', `Card payments are taken in US dollars, at Rs ${card.pkrPerUnit} to the dollar. Checkout shows the exact amount before you pay. Your bank may add its own fee for foreign payments.`]] : []),
          ['My card payment did not go through. What now?', 'Open the order from My orders. We hold your items for 30 minutes, so you can pay again or change to cash on delivery. Nothing is charged until Stripe confirms the payment.'],
          ['When do I get a refund?', 'When you cancel an order paid by card, the refund starts straight away. Banks usually show it in 5 to 10 days.'],
          ['Can I use JazzCash or EasyPaisa?', 'Not yet.'],
        ]
      : [
          ['How do I pay?', 'Cash on delivery. Pay the courier when the parcel arrives. The exact amount is on your order page.'],
          ['Can I pay by card, JazzCash or EasyPaisa?', 'Not yet. Cash on delivery is the only way to pay for now.'],
        ]),
  ]],
  ['returns', 'Returns', [
    ['Can I return something?', `Yes, within ${STORE.returnDays} days if it is unopened. Opened skincare cannot be resold, so we only take it back if it is faulty or the wrong item.`],
    ['Something arrived damaged. What now?', 'Contact us with your order number and tell us what happened.'],
  ]],
  ['skincare', 'Choosing products', [
    ['What is my skin type?', 'Wash your face and wait an hour. Tight means dry, shiny all over means oily, shiny only on the forehead and nose means combination, stinging or redness means sensitive, and comfortable means normal.'],
    ['What order do I use products in?', 'Cleanse, tone, treat, moisturise, then protect with sunscreen in the morning. Every product shows its step number.'],
    ['How do I try a new product safely?', 'Put a little on your inner arm and wait a day. Add one new product a week. If you have a skin condition or are pregnant, ask a doctor or pharmacist first.'],
  ]],
  ['privacy', 'Privacy', [
    ['What do you keep about me?', 'Your name, email, mobile number, address and orders, so we can deliver and help you. If you pay by card, Stripe handles the card details. Your password is stored in a scrambled form nobody can read.'],
    ['What happens to my chat with Roojiee AI?', 'Your messages, and the products or order details needed to answer them, are sent to Groq, the AI company that writes the replies. We never send your name, phone number, address or payment details from your orders, so please do not type them in the chat. Chats are deleted after 30 days, or straight away when you press “Start again”.'],
    ['What stays on my device?', 'Your cart, wishlist, recent searches and display settings. Clearing your browser data removes them.'],
  ]],
];

const Help = () => {
  usePageTitle('Help');
  const { hash } = useLocation();
  const { freeDeliveryFrom: free, standardFee: fee, card } = useCart();
  const [term, setTerm] = useState('');

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  const found = topics({ fee, free, card })
    .map(([id, title, questions]) => [id, title, questions.filter((q) => words.every((w) => `${title} ${q.join(' ')}`.toLowerCase().includes(w)))])
    .filter(([, , q]) => q.length);

  return (
    <div className="wrap max-w-4xl pt-6 lg:pt-10">
      <h1 className="title">How can we help?</h1>
      <div className="relative mt-5">
        <FiSearch className="pointer-events-none absolute left-4 top-4 h-5 w-5 text-muted" aria-hidden="true" />
        <input type="search" aria-label="Search help" placeholder="Search, for example “cancel” or “delivery”" className="control min-h-[54px] !pl-12" value={term} onChange={(e) => setTerm(e.target.value)} />
      </div>
      <p role="status" className="sr-only">{term && `${found.reduce((n, [, , q]) => n + q.length, 0)} answers found`}</p>

      <div className="mt-8 space-y-9">
        {found.map(([id, title, questions]) => (
          <section key={id} id={id}>
            <h2 className="heading">{title}</h2>
            <div className="mt-2 divide-y divide-line border-y border-line">
              {questions.map(([q, a]) => (
                <details key={q + (term ? 'open' : '')} open={Boolean(term) || hash === `#${id}`} className="group">
                  <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 py-2 font-medium hover:text-rose [&::-webkit-details-marker]:hidden">
                    {q}<FiChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="max-w-prose pb-5 text-muted">{a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
        {!found.length && <p className="rounded-2xl bg-subtle p-6">No answer mentions “{term}”. Try one word, or ask us directly below.</p>}
      </div>

      <section className="mt-12 flex flex-col items-start justify-between gap-5 rounded-3xl bg-pista p-6 sm:flex-row sm:items-center sm:p-8">
        <div><h2 className="heading">Still stuck?</h2><p className="text-pista-ink">Call {STORE.phone}, or send us a message.</p></div>
        <Button to="/contact">Contact us</Button>
      </section>
    </div>
  );
};

export default Help;
