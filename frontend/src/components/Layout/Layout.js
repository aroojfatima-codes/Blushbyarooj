import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { FiWifiOff } from 'react-icons/fi';
import { useSettings } from '../../context/SettingsContext';
import Footer from './Footer';
import Navbar, { BottomNav } from './Navbar';
import SettingsDialog from './SettingsDialog';
import RoojieeChat from '../Chat/RoojieeChat';

const OfflineBar = () => {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return (
    <div role="status">
      {offline && (
        <p className="flex items-center justify-center gap-2 bg-ink px-4 py-2 text-center text-sm font-medium text-page">
          <FiWifiOff className="shrink-0" aria-hidden="true" /> You are offline. Your cart is safe, and the shop will work again when you reconnect.
        </p>
      )}
    </div>
  );
};

const Layout = ({ children }) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { shortcuts = true } = useSettings();
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  const main = useRef(null);
  const search = useRef(null);
  const firstPage = useRef(true);

  // Start each new page at the top and tell screen readers it changed. Going back keeps your place.
  useEffect(() => {
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    if (hash) return;
    if (navigationType !== 'POP') window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!shortcuts) return undefined;
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      const actions = {
        '/': () => (search.current?.offsetParent ? search.current.focus() : setSearchOpen(true)),
        '?': () => setSettingsOpen(true),
        c: () => navigate('/cart'),
        w: () => navigate('/wishlist'),
        o: () => navigate('/orders'),
      };
      const run = actions[e.key.toLowerCase()];
      if (run) {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, shortcuts]);

  return (
    <div className="flex min-h-[100dvh] flex-col">
      <a href="#main" className="sr-only z-50 rounded-xl bg-rose px-5 py-3 font-semibold text-rose-on focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <OfflineBar />
      <Navbar onOpenSettings={() => setSettingsOpen(true)} searchRef={search} searchOpen={searchOpen} setSearchOpen={setSearchOpen} />
      <main id="main" ref={main} tabIndex={-1} className="flex-1">{children}</main>
      <Footer onOpenSettings={() => setSettingsOpen(true)} />
      <BottomNav />
      <RoojieeChat />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};

export default Layout;
