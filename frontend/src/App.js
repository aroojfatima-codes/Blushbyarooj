import React, { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { SettingsProvider } from './context/SettingsContext';
import { ConfirmProvider } from './components/UI/Dialog';
import Layout from './components/Layout/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import Home from './pages/Home';

// Each page downloads when it is first opened, which keeps the first visit fast
const Products = lazy(() => import('./pages/Products'));
const ProductDetails = lazy(() => import('./pages/ProductDetails'));
const Routine = lazy(() => import('./pages/Routine'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Orders = lazy(() => import('./pages/Orders'));
const OrderDetails = lazy(() => import('./pages/OrderDetails'));
const Wishlist = lazy(() => import('./pages/Wishlist'));
const Profile = lazy(() => import('./pages/Profile'));
const SignIn = lazy(() => import('./pages/SignIn'));
const SignUp = lazy(() => import('./pages/SignUp'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Help = lazy(() => import('./pages/Help'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));
const AdminPanel = lazy(() => import('./pages/AdminPanel'));
const NotFound = lazy(() => import('./pages/NotFound'));

const PageLoading = () => (
  <div role="status" className="min-h-[70vh]">
    <div className="h-1 overflow-hidden bg-line"><div className="h-full w-2/5 animate-loadbar bg-rose" /></div>
    <span className="sr-only">Loading page</span>
  </div>
);

const Pages = () => {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          {/* Anyone can browse and fill a cart. Signing in is only needed to order. */}
          <Route path="/" element={<Home />} />
          <Route path="/products" element={<Products />} />
          <Route path="/product/:id" element={<ProductDetails />} />
          <Route path="/routine" element={<Routine />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/help" element={<Help />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />

          <Route path="/checkout" element={<ProtectedRoute reason="Sign in to place your order. Your cart is saved."><Checkout /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute reason="Sign in to see your orders."><Orders /></ProtectedRoute>} />
          <Route path="/order/:id" element={<ProtectedRoute reason="Sign in to see this order."><OrderDetails /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute reason="Sign in to see your details."><Profile /></ProtectedRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminPanel /></AdminRoute>} />

          {/* Old footer links that used to lead to a 404 */}
          <Route path="/faq" element={<Navigate to="/help" replace />} />
          <Route path="/shipping" element={<Navigate to="/help#delivery" replace />} />
          <Route path="/returns" element={<Navigate to="/help#returns" replace />} />
          <Route path="/privacy" element={<Navigate to="/help#privacy" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
};

// Phones show messages under the header, so they never cover the field or button in use
const Toasts = () => {
  const query = '(max-width: 639px)';
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setPhone(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return (
    <Toaster
      position={phone ? 'top-center' : 'bottom-center'}
      containerClassName="!bottom-20 !top-[4.5rem] md:!bottom-6"
      toastOptions={{
        className: '!max-w-md !rounded-xl !bg-ink !px-4 !py-3 !text-page !shadow-xl',
        success: { iconTheme: { primary: 'rgb(var(--page))', secondary: 'rgb(var(--ink))' } },
        error: { iconTheme: { primary: '#E5484D', secondary: '#fff' } },
      }}
    />
  );
};

const App = () => (
  <ErrorBoundary>
    <BrowserRouter>
      <SettingsProvider>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <ConfirmProvider>
                <Layout><Pages /></Layout>
                <Toasts />
              </ConfirmProvider>
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </SettingsProvider>
    </BrowserRouter>
  </ErrorBoundary>
);

export default App;
