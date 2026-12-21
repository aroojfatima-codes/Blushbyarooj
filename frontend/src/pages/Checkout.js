import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { FiCheck, FiCreditCard, FiLock, FiTruck } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { orderService } from '../services/orderService';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { cardCharge, formatCharge, formatPrice, readStore, writeStore } from '../utils/helpers';
import { STORE } from '../utils/constants';
import { leaving } from '../utils/leaving';
import { address as addressRules, email, normalisePhone, validate } from '../utils/validators';
import Button from '../components/UI/Button';
import Alert from '../components/UI/Alert';
import ProductImage, { tintFor } from '../components/UI/ProductImage';
import AddressFields from '../components/Cart/AddressFields';
import { Totals } from '../components/Cart/CartSummary';

const rules = { ...addressRules, email };
const FIELDS = Object.keys(rules);
const pick = (from = {}) => Object.fromEntries(FIELDS.map((k) => [k, from[k] || '']));

const Progress = ({ stage }) => (
  <ol className="mt-5 grid grid-cols-3 gap-2 sm:gap-4" aria-label="Checkout progress">
    {['Cart', 'Delivery', 'Check'].map((label, i) => {
      const done = i < stage;
      const current = i === stage;
      return (
        <li key={label} aria-current={current ? 'step' : undefined} className="min-w-0">
          <span
            aria-hidden="true"
            className={`block h-1.5 rounded-full transition-colors duration-200 ${done ? 'bg-pista-ink' : current ? 'bg-rose' : 'bg-line'}`}
          />
          <span className={`mt-2 flex items-center gap-1.5 text-xs font-medium sm:text-sm ${done ? 'text-pista-ink' : current ? 'text-ink' : 'text-muted'}`}>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.65rem] ${done ? 'bg-pista text-pista-ink' : current ? 'bg-rose text-rose-on' : 'border border-field'}`}>
              {done ? <FiCheck className="h-3 w-3" aria-hidden="true" /> : i + 1}
            </span>
            <span className="truncate">{label}</span>
          </span>
        </li>
      );
    })}
  </ol>
);

const Items = ({ items }) => (
  <ul className="space-y-3">
    {items.map((i) => (
      <li key={i._id} className="flex items-center gap-3">
        <span className={`h-16 w-14 shrink-0 overflow-hidden rounded-lg ${tintFor(i)}`}><ProductImage src={i.image} className="h-full w-full" /></span>
        <span className="min-w-0 flex-1 leading-snug"><span className="block">{i.title}</span><span className="text-sm text-muted">Quantity {i.quantity}</span></span>
        <span className="shrink-0 font-medium tabular-nums">{formatPrice(i.price * i.quantity)}</span>
      </li>
    ))}
  </ul>
);

// Two large choices with the facts that decide between them
const PaymentChoice = ({ value, onChange, options }) => (
  <fieldset className="panel p-5">
    <legend className="float-left mb-3 w-full font-display text-xl font-bold">How do you want to pay?</legend>
    <div className="clear-both grid gap-3 sm:grid-cols-2">
      {options.map(({ id, title, detail, Icon }) => (
        <label key={id} className={`flex cursor-pointer gap-3 rounded-2xl border p-4 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-rose ${value === id ? 'border-rose bg-rose-soft' : 'border-field hover:border-ink'}`}>
          <input type="radio" name="payment" className="radio mt-0.5 !ring-0" checked={value === id} onChange={() => onChange(id)} />
          <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2 font-semibold">{title}<Icon className="h-5 w-5 shrink-0" aria-hidden="true" /></span><span className="mt-1 block text-sm text-muted">{detail}</span></span>
        </label>
      ))}
    </div>
  </fieldset>
);

const Checkout = () => {
  const { user, updateProfile } = useAuth();
  const { cartItems, itemCount, subtotal, deliveryFee, total, clearCart, card } = useCart();
  const navigate = useNavigate();
  const placed = useRef(false);
  const heading = useRef(null);
  const draftKey = `checkout-${user._id}`;

  // Start from an unfinished draft, then the saved address, then what we know about the person
  const [initial] = useState(() => {
    const saved = pick(user.address);
    const known = { ...saved, fullName: saved.fullName || user.name, phone: saved.phone || user.phone || '', email: saved.email || user.email };
    return { ...known, ...readStore(draftKey, {}, window.sessionStorage) };
  });
  const [stage, setStage] = useState(() => (user.address?.street && !Object.keys(validate(initial, rules)).length ? 2 : 1));
  const [remember, setRemember] = useState(true);
  const { values, setValues, field, submit, formRef } = useForm(initial, rules);
  const [method, setMethod] = useState('COD');
  const payment = card.enabled ? method : 'COD';
  const charge = card.enabled ? formatCharge(cardCharge(cartItems, deliveryFee, card), card.currency) : '';
  const order = useForm({}, {});
  usePageTitle(stage === 1 ? 'Checkout: delivery' : 'Checkout: check and order');

  useEffect(() => writeStore(draftKey, values, window.sessionStorage), [draftKey, values]);

  const moveTo = (next) => {
    setStage(next);
    window.scrollTo(0, 0);
    requestAnimationFrame(() => heading.current?.focus());
  };

  if (!cartItems.length && !placed.current) return <Navigate to="/cart" replace />;

  const toReview = submit(async (address) => {
    setValues({ ...address, phone: normalisePhone(address.phone), street: address.street.trim(), city: address.city.trim(), email: address.email.trim() });
    moveTo(2);
  });

  const placeOrder = order.submit(async () => {
    const shippingAddress = { ...values, country: 'Pakistan' };
    const { data, checkoutUrl } = await orderService.createOrder({
      orderItems: cartItems.map((i) => ({ product: i._id, qty: i.quantity })),
      shippingAddress,
      paymentMethod: payment,
    });
    placed.current = true;
    if (remember) await updateProfile({ address: shippingAddress, ...(!user.phone && { phone: values.phone }) }).catch(() => {});
    sessionStorage.removeItem(draftKey);
    // Put the order page behind Stripe's page, so the browser's Back button lands somewhere useful
    leaving.orderId = checkoutUrl ? data._id : null;
    navigate(`/order/${data._id}`, { replace: true, state: checkoutUrl ? undefined : { placed: true } });
    clearCart({ silent: true });
    if (checkoutUrl) window.location.assign(checkoutUrl);
  });

  return (
    <div className="wrap max-w-6xl pt-6 lg:pt-10">
      <h1 ref={heading} tabIndex={-1} className="title">{stage === 1 ? 'Where should we deliver?' : 'Check and place your order'}</h1>
      <Progress stage={stage} />

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_23rem] lg:gap-14">
        {stage === 1 ? (
          <form ref={formRef} onSubmit={toReview} noValidate className="pb-24 md:pb-0">
            <AddressFields field={field} withEmail />
            <label className="mt-5 flex min-h-[44px] cursor-pointer items-center gap-3">
              <input type="checkbox" className="check" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Save this address for next time
            </label>
            {/* On phones the total and the next step stay in reach */}
            <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-page px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 md:static md:mt-6 md:justify-between md:border-0 md:bg-transparent md:p-0">
              <Button variant="quiet" to="/cart" className="max-sm:px-3">Back<span className="hidden sm:inline">&nbsp;to cart</span></Button>
              <p className="leading-tight md:hidden"><span className="block text-xs text-muted">Total</span><span className="font-semibold tabular-nums">{formatPrice(total)}</span></p>
              <Button type="submit" size="lg" className="flex-1 md:flex-none">Continue to check order</Button>
            </div>
          </form>
        ) : (
          <div className="space-y-6 pb-28 md:pb-0">
            <section className="panel p-5">
              <div className="flex items-start justify-between gap-4">
                <h2 className="font-display text-xl font-bold">Deliver to</h2>
                <button type="button" className="link -my-2 min-h-[44px] px-2" onClick={() => moveTo(1)}>Change<span className="sr-only"> delivery address</span></button>
              </div>
              <address className="mt-1 not-italic">{values.fullName}, {values.phone}<br />{values.street}<br />{values.city} {values.zipCode}, {values.state}</address>
              <p className="mt-2 break-words">Order emails go to <span className="font-medium">{values.email}</span></p>
              <p className="mt-1 text-muted">Arrives in {STORE.deliveryTime}.</p>
            </section>
            {card.enabled ? (
              <PaymentChoice
                value={payment}
                onChange={setMethod}
                options={[
                  { id: 'COD', title: 'Cash on delivery', detail: `Have ${formatPrice(total)} ready when the courier arrives.`, Icon: FiTruck },
                  { id: 'Card', title: 'Card', detail: card.currency === 'pkr' ? `Pay ${charge} now on Stripe's secure page.` : `Pay ${charge} now on Stripe's secure page. That is ${formatPrice(total)} at Rs ${card.pkrPerUnit} to the dollar.`, Icon: FiCreditCard },
                ]}
              />
            ) : (
              <section className="panel p-5">
                <h2 className="font-display text-xl font-bold">Pay with cash on delivery</h2>
                <p className="mt-1">Have {formatPrice(total)} ready when the courier arrives. You pay nothing now.</p>
              </section>
            )}
            <section className="panel p-5">
              <div className="mb-3 flex items-start justify-between gap-4"><h2 className="font-display text-xl font-bold">Your items</h2><Link className="link -my-2 inline-flex min-h-[44px] items-center px-2" to="/cart">Change<span className="sr-only"> items</span></Link></div>
              <Items items={cartItems} />
            </section>
            {order.formError && (
              <Alert title="Your order was not placed" action={<Button size="sm" variant="secondary" to="/cart">Review cart</Button>}>{order.formError.replace(/\.$/, '')}. Nothing has been charged, and your cart is unchanged.</Alert>
            )}
            <p className="flex items-center justify-center gap-2 text-center text-sm text-muted"><FiLock className="shrink-0" aria-hidden="true" /> {payment === 'Card' ? 'Stripe handles your card. We never see the number.' : 'You can cancel until it ships.'}</p>
            {/* Sticky total and place button on phones; inline on larger screens */}
            <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-page px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 md:static md:border-0 md:bg-transparent md:p-0">
              <p className="leading-tight md:hidden"><span className="block text-xs text-muted">Total to pay</span><span className="text-lg font-semibold tabular-nums">{formatPrice(total)}</span></p>
              <Button size="lg" className="flex-1" loading={order.saving} loadingText={payment === 'Card' ? 'Opening secure payment' : 'Placing your order'} onClick={placeOrder}>
                {payment === 'Card' ? `Continue to pay ${charge}` : `Place order, ${formatPrice(total)}`}
              </Button>
            </div>
          </div>
        )}

        <aside className="panel p-5 lg:sticky lg:top-24" aria-label="Order summary">
          {stage === 1 && <div className="mb-5 hidden lg:block"><Items items={cartItems} /></div>}
          <Totals count={itemCount} subtotal={subtotal} deliveryFee={deliveryFee} total={total} />
        </aside>
      </div>
    </div>
  );
};

export default Checkout;
