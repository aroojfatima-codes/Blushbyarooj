import React, { useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/UI/Dialog';
import { productService } from '../services/productService';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatPrice, plural } from '../utils/helpers';
import Button from '../components/UI/Button';
import Alert from '../components/UI/Alert';
import MissingStep from '../components/Cart/MissingStep';
import CartItem from '../components/Cart/CartItem';
import { DeliveryProgress, Totals } from '../components/Cart/CartSummary';
import { EmptyState } from '../components/UI/Bits';

const Cart = () => {
  usePageTitle('Your cart');
  const { user } = useAuth();
  const { cartItems, itemCount, subtotal, deliveryFee, total, clearCart, syncCart, card } = useCart();
  const confirm = useConfirm();

  // Prices and stock may have changed since these were added
  useEffect(() => {
    if (!cartItems.length) return;
    productService.getProducts({ ids: cartItems.map((i) => i._id).join(','), limit: 100 }).then(({ data }) => syncCart(data)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!cartItems.length) {
    return (
      <>
        <h1 className="sr-only">Your cart</h1>
        <EmptyState image="/images/products/five-step-starter-set.svg" title="Your cart is empty" action="Find my routine" to="/routine" secondary={<Button variant="secondary" to="/products">Shop all</Button>}>
          Answer one question and we will suggest a product for each step.
        </EmptyState>
      </>
    );
  }

  const blocked = cartItems.filter((i) => i.quantity > i.countInStock);
  const empty = async () => {
    if (await confirm({ title: 'Empty your cart?', body: `This removes ${plural(itemCount, 'item')}.`, confirm: 'Empty cart', cancel: 'Keep my items' })) clearCart();
  };

  return (
    <div className="wrap pt-6 lg:pt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="title">Your cart</h1>
        <button type="button" onClick={empty} className="min-h-[44px] font-medium text-muted underline underline-offset-4 hover:text-danger">Empty cart</button>
      </div>
      <div className="mt-2 grid items-start gap-8 lg:grid-cols-[1fr_24rem] lg:gap-14">
        <div>
          <ul className="divide-y divide-line border-b border-line">{cartItems.map((item) => <CartItem key={item._id} item={item} />)}</ul>
          <MissingStep />
        </div>
        <aside className="panel space-y-5 p-5 sm:p-6 lg:sticky lg:top-24" aria-label="Order summary">
          <DeliveryProgress />
          <Totals count={itemCount} subtotal={subtotal} deliveryFee={deliveryFee} total={total} />
          {blocked.length > 0 ? (
            <Alert tone="warning" title="Check your cart first">{blocked.map((i) => i.title).join(', ')} {blocked.length === 1 ? 'needs' : 'need'} a change before you can check out.</Alert>
          ) : (
            <>
              <Button full size="lg" to="/checkout" className="max-md:hidden">Go to checkout</Button>
              {/* On phones the total and the next step stay in reach, however long the cart is */}
              <div className="fixed inset-x-0 bottom-0 z-20 !mt-0 flex items-center justify-between gap-4 border-t border-line bg-page px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 md:hidden">
                <p className="leading-tight"><span className="block text-sm text-muted">Total to pay</span><span className="text-lg font-semibold tabular-nums">{formatPrice(total)}</span></p>
                <Button to="/checkout">Go to checkout</Button>
              </div>
            </>
          )}
          <Button full variant="quiet" to="/products">Keep shopping</Button>
          <p className="text-center text-sm text-muted">{user ? (card.enabled ? 'Pay by card, or in cash when it arrives.' : 'You pay cash when it arrives.') : 'You will sign in next. Your cart stays saved.'}</p>
        </aside>
      </div>
    </div>
  );
};

export default Cart;
