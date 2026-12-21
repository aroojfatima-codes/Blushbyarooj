import React from 'react';
import { Link } from 'react-router-dom';
import { FiChevronRight } from 'react-icons/fi';
import { orderService } from '../services/orderService';
import { useAsync } from '../hooks/useAsync';
import { usePageTitle } from '../hooks/usePageTitle';
import { awaitsPayment, formatDate, formatPrice, orderNumber, plural } from '../utils/helpers';
import { LoadError } from '../components/UI/Alert';
import ProductImage from '../components/UI/ProductImage';
import { EmptyState, StatusBadge } from '../components/UI/Bits';

const Orders = () => {
  usePageTitle('My orders');
  const { data: orders, error, reload } = useAsync(() => orderService.getMyOrders().then((r) => r.data), []);

  return (
    <div className="wrap max-w-4xl pt-6 lg:pt-10">
      <h1 className="title">My orders</h1>
      <div className="mt-6">
        {error ? (
          <LoadError error={error} onRetry={reload} title="Your orders did not load" />
        ) : !orders ? (
          <div role="status" className="space-y-4">{[1, 2, 3].map((n) => <div key={n} className="skeleton h-36 !rounded-2xl" />)}<span className="sr-only">Loading orders</span></div>
        ) : !orders.length ? (
          <EmptyState image="/images/products/gulab-toner.svg" title="No orders yet" action="Start shopping" to="/products">When you place an order, you can track it, cancel it or buy it again from here.</EmptyState>
        ) : (
          <ul className="space-y-4">
            {orders.map((o) => (
              <li key={o._id} className="panel relative p-4 hover:border-field sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <h2 className="font-semibold"><Link to={`/order/${o._id}`} className="after:absolute after:inset-0 after:rounded-2xl hover:text-rose">Order {orderNumber(o._id)}</Link></h2>
                  <StatusBadge status={o.orderStatus} unpaid={awaitsPayment(o)} />
                </div>
                <p className="text-sm text-muted">Placed {formatDate(o.createdAt)}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {o.orderItems.slice(0, 4).map((i) => <span key={i._id} className="h-14 w-12 overflow-hidden rounded-lg bg-rose-soft sm:h-16 sm:w-14"><ProductImage src={i.image} alt={i.name} className="h-full w-full" /></span>)}
                  {o.orderItems.length > 4 && <span className="px-1 text-sm text-muted">and {o.orderItems.length - 4} more</span>}
                  <span className="ml-auto text-right"><span className="block font-semibold tabular-nums">{formatPrice(o.totalPrice)}</span><span className="text-sm text-muted">{plural(o.orderItems.reduce((s, i) => s + i.qty, 0), 'item')}</span></span>
                  <FiChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default Orders;
