import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FiCheck, FiClipboard, FiCopy, FiCreditCard, FiHome, FiPackage, FiRotateCcw, FiTruck } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { orderService } from '../services/orderService';
import { productService } from '../services/productService';
import { useAsync } from '../hooks/useAsync';
import { usePageTitle } from '../hooks/usePageTitle';
import { useConfirm } from '../components/UI/Dialog';
import { notify } from '../utils/notify';
import { awaitsPayment, formatCharge, formatDateTime, formatDate, formatTime, formatPrice, imageUrl, orderNumber } from '../utils/helpers';
import { STORE } from '../utils/constants';
import { leaving } from '../utils/leaving';
import Button from '../components/UI/Button';
import Alert, { LoadError } from '../components/UI/Alert';
import ProductImage from '../components/UI/ProductImage';
import { Breadcrumbs, EmptyState, StatusBadge } from '../components/UI/Bits';
import { Totals } from '../components/Cart/CartSummary';

const STAGES = [
  ['Pending', 'Order received', FiClipboard, 'bg-step-1 text-white'],
  ['Processing', 'Being packed', FiPackage, 'bg-step-2 text-white'],
  ['Shipped', 'On its way', FiTruck, 'bg-step-3 text-white'],
  ['Delivered', 'Delivered', FiHome, 'bg-step-4 text-[#2A1020]'],
];

const Timeline = ({ order }) => {
  if (order.orderStatus === 'Cancelled') {
    const at = order.statusHistory?.find((h) => h.status === 'Cancelled')?.at;
    return <Alert tone="info" title="This order was cancelled">{at ? `Cancelled ${formatDateTime(at)}. ` : ''}{order.card?.refundedAt ? `We refunded ${formatCharge(order.card.amount, order.card.currency)} to your card on ${formatDate(order.card.refundedAt)}. Banks usually show it in 5 to 10 days.` : 'You have nothing to pay.'}</Alert>;
  }
  const now = STAGES.findIndex(([s]) => s === order.orderStatus);
  return (
    <ol className="-mx-4 flex items-end overflow-hidden bg-rose-soft px-0 pt-6 sm:mx-0 sm:rounded-[2rem]" aria-label="Order progress">
      {STAGES.map(([status, label, Icon, block], i) => {
        const at = order.statusHistory?.find((h) => h.status === status)?.at || (i === 0 && order.createdAt);
        const done = i <= now;
        return (
          <li key={status} aria-current={i === now ? 'step' : undefined} className="min-w-0 flex-1 animate-rise" style={{ animationDelay: `${i * 90}ms` }}>
            {i === now && <img src={imageUrl(order.orderItems[0]?.image)} alt="" width="400" height="480" className="relative mx-auto -mb-1 h-24 w-20 object-contain sm:-mb-1.5 sm:h-32 sm:w-28" />}
            <div className={`px-2.5 pt-3 sm:px-5 sm:pt-4 ${done ? block : 'bg-off text-off-ink'}`} style={{ height: `${7.5 + i * 2}rem` }}>
              {i < now ? <FiCheck className="h-6 w-6" strokeWidth={3} aria-hidden="true" /> : <Icon className="h-6 w-6" aria-hidden="true" />}
              <span className="mt-1.5 block text-xs font-semibold leading-tight xs:text-sm sm:text-base">{label}</span>
              {done && at && <span className="mt-0.5 block text-xs leading-tight sm:text-sm">{formatDateTime(at)}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
};

// The moment after ordering deserves more than a small green box
const Thanks = ({ name, children }) => (
  <div role="status" className="mb-8 flex animate-fade-in flex-col gap-4 rounded-[2rem] bg-step-3 p-6 text-white sm:flex-row sm:items-center sm:gap-6 sm:p-8">
    <span className="grid h-16 w-16 shrink-0 animate-pop place-items-center rounded-full bg-white text-step-3"><FiCheck className="h-9 w-9" strokeWidth={3} aria-hidden="true" /></span>
    <div><p className="font-display text-3xl font-bold leading-tight sm:text-4xl">Thank you, {name}</p><p className="mt-1 max-w-2xl text-lg">{children}</p></div>
  </div>
);

const paymentNote = (order) => {
  if (order.card?.refundedAt) return `Refunded ${formatCharge(order.card.amount, order.card.currency)} to your card`;
  if (order.isPaid && order.paymentMethod === 'Card') return `Paid ${formatCharge(order.card.amount, order.card.currency)} by card, ${formatDate(order.paidAt)}`;
  if (order.isPaid) return `Paid in cash, ${formatDate(order.paidAt)}`;
  if (order.orderStatus === 'Cancelled') return 'Nothing to pay';
  return order.paymentMethod === 'Card' ? 'Card payment not finished' : 'Cash on delivery';
};

const OrderDetails = () => {
  const { id } = useParams();
  const { state } = useLocation();
  const { user } = useAuth();
  const { addManyToCart } = useCart();
  const confirm = useConfirm();
  const [busy, setBusy] = useState('');
  const { data: order, error, reload } = useAsync(() => orderService.getOrderById(id).then((r) => r.data), [id]);
  usePageTitle(`Order ${orderNumber(id)}`);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Keep what Stripe sent us back with, then clean the address so a reload does not repeat it
  const [returned, setReturned] = useState(params.get('payment'));
  const [isLeaving, setIsLeaving] = useState(leaving.orderId === id);
  const [checking, setChecking] = useState(params.get('payment') === 'success');

  useEffect(() => {
    if (!returned) return;
    navigate(`/order/${id}`, { replace: true });
    if (returned !== 'success') return;
    orderService
      .confirmPayment(id)
      .catch((e) => notify(e.message, { type: 'error' }))
      .then(reload)
      .finally(() => setChecking(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pages restored by the Back button keep their old state, so load the order again
  useEffect(() => {
    const restored = (e) => {
      if (!e.persisted) return;
      leaving.orderId = null;
      setIsLeaving(false);
      setBusy('');
      reload();
    };
    window.addEventListener('pageshow', restored);
    return () => window.removeEventListener('pageshow', restored);
  }, [reload]);

  if (error?.status === 404) return <EmptyState wholePage title="We could not find that order" action="See my orders" to="/orders">Check the link, or find the order in your list.</EmptyState>;
  if (error) return <div className="wrap pt-10"><LoadError error={error} onRetry={reload} title="This order did not load" /></div>;
  if (!order) return <div role="status" className="wrap max-w-5xl space-y-4 pt-10"><div className="skeleton h-10 w-60" /><div className="skeleton h-40 w-full" /><div className="skeleton h-60 w-full" /><span className="sr-only">Loading order</span></div>;

  const unpaid = awaitsPayment(order);
  const a = order.shippingAddress;
  const isMine = order.user?._id === user._id;
  const canCancel = isMine && ['Pending', 'Processing'].includes(order.orderStatus);
  const subtotal = order.orderItems.reduce((s, i) => s + i.price * i.qty, 0);

  const cancel = async () => {
    const yes = await confirm({ title: 'Cancel this order?', body: `${order.isPaid ? `We stop packing it and refund ${formatCharge(order.card.amount, order.card.currency)} to your card.` : 'We stop packing it and you pay nothing.'} This cannot be undone, but you can order the same items again.`, confirm: 'Cancel order', cancel: 'Keep order' });
    if (!yes) return;
    setBusy('cancel');
    try {
      await orderService.cancelOrder(id);
      notify('Order cancelled');
      await reload();
    } catch (e) {
      notify(e.message, { type: 'error' });
      reload();
    }
    setBusy('');
  };

  const payNow = async () => {
    setBusy('pay');
    try {
      const { checkoutUrl } = await orderService.payByCard(id);
      if (checkoutUrl) {
        window.location.assign(checkoutUrl);
        return;
      }
    } catch (e) {
      notify(e.message, { type: 'error' });
    }
    await reload();
    setBusy('');
  };

  const payCash = async () => {
    setBusy('cash');
    try {
      await orderService.payOnDelivery(id);
      setReturned(null);
      notify(`Changed to cash on delivery. Have ${formatPrice(order.totalPrice)} ready.`);
    } catch (e) {
      notify(e.message, { type: 'error' });
    }
    await reload();
    setBusy('');
  };

  const buyAgain = async () => {
    setBusy('again');
    try {
      const { data } = await productService.getProducts({ ids: order.orderItems.map((i) => i.product).join(','), limit: 100 });
      const available = data.filter((p) => p.countInStock > 0).map((p) => ({ ...p, quantity: order.orderItems.find((i) => i.product === p._id).qty }));
      if (available.length) addManyToCart(available);
      if (available.length < order.orderItems.length) notify(available.length ? 'Some items are out of stock, so we left them out.' : 'These items are all out of stock right now.', { type: 'error', id: 'left-out' });
    } catch (e) {
      notify(e.message, { type: 'error' });
    }
    setBusy('');
  };

  const copy = () => navigator.clipboard?.writeText(orderNumber(id)).then(() => notify('Order number copied'), () => notify('Copying is blocked in this browser. Select the number instead.', { type: 'error' }));

  return (
    <div className="wrap max-w-5xl pt-5 lg:pt-8">
      <Breadcrumbs trail={[isMine ? { label: 'My orders', to: '/orders' } : { label: 'Manage orders', to: '/admin?tab=orders' }, { label: `Order ${orderNumber(id)}` }]} />
      {checking && <Alert tone="info" title="Checking your payment" className="mb-6">This takes a few seconds. You do not need to pay again.</Alert>}
      {!checking && returned === 'success' && order.isPaid && order.orderStatus === 'Pending' && (
        <Thanks name={user.name.split(' ')[0]}>Payment received. {formatCharge(order.card.amount, order.card.currency)} was paid by card and your order is placed. It should arrive in {STORE.deliveryTime}.{a.email && ` We are sending the details to ${a.email}.`}</Thanks>
      )}
      {!checking && isMine && unpaid && !isLeaving && (
        <Alert
          tone="warning"
          className="mb-6"
          title="This order is not paid yet"
          action={
            <div className="flex flex-col gap-3 xs:flex-row">
              <Button size="sm" className="min-h-[44px]" icon={FiCreditCard} loading={busy === 'pay'} loadingText="Opening secure payment" onClick={payNow}>Pay {formatCharge(order.card.amount, order.card.currency)} by card</Button>
              <Button size="sm" className="min-h-[44px]" variant="secondary" loading={busy === 'cash'} loadingText="Changing" onClick={payCash}>Pay cash on delivery instead</Button>
            </div>
          }
        >
          Nothing has been charged. We are holding your items until {formatTime(order.card.expiresAt)}, then the order is cancelled.
        </Alert>
      )}
      {isLeaving && unpaid && <Alert tone="info" title="Opening Stripe's secure payment page" className="mb-6">If it does not open, <button type="button" className="link" onClick={payNow}>open it again</button>.</Alert>}
      {state?.placed && order.orderStatus === 'Pending' && (
        <Thanks name={user.name.split(' ')[0]}>Your order is placed. Have {formatPrice(order.totalPrice)} in cash ready. It should arrive in {STORE.deliveryTime}, and the courier will call {a.phone} first.{a.email && ` We are sending the details to ${a.email}.`}</Thanks>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="title">Order {orderNumber(id)}</h1>
        <button type="button" onClick={copy} aria-label="Copy order number" title="Copy order number" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-subtle"><FiCopy aria-hidden="true" /></button>
        <StatusBadge status={order.orderStatus} unpaid={unpaid} />
      </div>
      <p className="text-muted">Placed {formatDate(order.createdAt)}{!isMine && ` by ${order.user?.name || 'a deleted account'}`}</p>

      <section className="mt-6"><h2 className="sr-only">Progress</h2>{!unpaid && <Timeline order={order} />}</section>

      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1fr_22rem] lg:gap-12">
        <section>
          <h2 className="font-display text-2xl font-bold">Items</h2>
          <ul className="mt-2 divide-y divide-line">
            {order.orderItems.map((i) => (
              <li key={i._id} className="flex items-center gap-4 py-4">
                <span className="h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-rose-soft"><ProductImage src={i.image} className="h-full w-full" /></span>
                <span className="min-w-0 flex-1"><Link to={`/product/${i.product}`} className="font-medium hover:text-rose hover:underline">{i.name}</Link><span className="block text-sm text-muted">{i.qty} × {formatPrice(i.price)}</span></span>
                <span className="font-semibold tabular-nums">{formatPrice(i.price * i.qty)}</span>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-5">
          <section className="panel p-5">
            <Totals count={order.orderItems.reduce((s, i) => s + i.qty, 0)} subtotal={subtotal} deliveryFee={order.shippingPrice} total={order.totalPrice} label={order.isPaid || order.orderStatus === 'Cancelled' ? 'Total' : undefined} />
            <p className="mt-3 text-sm text-muted">{paymentNote(order)}</p>
          </section>
          <section className="panel p-5">
            <h2 className="font-semibold">Deliver to</h2>
            <address className="mt-1 not-italic text-muted">{a.fullName && <>{a.fullName}{a.phone && `, ${a.phone}`}<br /></>}{a.street}<br />{a.city} {a.zipCode}, {a.state}{a.email && <span className="mt-1 block break-words">{a.email}</span>}</address>
          </section>
          <div className="grid gap-3">
            {isMine && !unpaid && <Button icon={FiRotateCcw} loading={busy === 'again'} onClick={buyAgain}>Buy these again</Button>}
            {canCancel && <Button variant="danger" loading={busy === 'cancel'} loadingText="Cancelling" onClick={cancel}>Cancel order</Button>}
            <Button variant="quiet" to={`/contact?order=${orderNumber(id)}`}>Get help with this order</Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderDetails;
