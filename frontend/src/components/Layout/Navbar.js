import React, { Fragment, useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Transition } from '@headlessui/react';
import { FiGrid, FiHeart, FiHome, FiList, FiLogOut, FiMoon, FiPackage, FiSearch, FiShoppingBag, FiUser } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { STORE } from '../../utils/constants';
import { plural } from '../../utils/helpers';
import Button from '../UI/Button';
import { Drawer } from '../UI/Dialog';
import Logo from './Logo';
import SearchBox from './SearchBox';

const Badge = ({ count }) =>
  count > 0 && (
    <span key={count} aria-hidden="true" className="absolute -right-2.5 -top-2 grid animate-pop ring-2 ring-page h-5 min-w-[1.25rem] place-items-center rounded-full bg-rose px-1 text-xs font-semibold tabular-nums text-rose-on">
      {count > 99 ? '99+' : count}
    </span>
  );

const IconLink = ({ to, icon: Icon, label, text, count = 0, className = '' }) => (
  <NavLink
    to={to}
    aria-label={count ? `${label}, ${plural(count, 'item')}` : label}
    className={({ isActive }) => `flex min-h-[44px] items-center gap-2 rounded-xl px-2.5 font-medium hover:bg-subtle ${isActive ? 'text-rose' : ''} ${className}`}
  >
    <span className="relative"><Icon className="h-6 w-6" aria-hidden="true" /><Badge count={count} /></span>
    {text && <span className="hidden xl:inline">{text}</span>}
  </NavLink>
);

const AccountMenu = () => {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (!user) {
    const from = location.pathname.startsWith('/sign') ? location.state?.from : location.pathname + location.search;
    return <Button to="/signin" state={{ from }} size="sm" variant="secondary" className="ml-1 hidden min-h-[44px] whitespace-nowrap sm:inline-flex">Sign in</Button>;
  }

  const items = [
    ['/orders', 'My orders', FiPackage],
    ['/profile', 'My details', FiUser],
    ...(isAdmin ? [['/admin', 'Manage store', FiGrid]] : []),
  ];
  const row = (active) => `flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left ${active ? 'bg-subtle' : ''}`;

  return (
    <Menu as="div" className="relative hidden sm:block">
      <Menu.Button className="flex min-h-[44px] items-center gap-2 rounded-xl px-2 font-medium hover:bg-subtle">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-step-2 text-sm font-semibold text-white" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
        <span className="hidden max-w-[7rem] truncate xl:block">{user.name.split(' ')[0]}</span>
        <span className="sr-only">Account menu</span>
      </Menu.Button>
      <Transition as={Fragment} enter="transition duration-100" enterFrom="opacity-0 -translate-y-1" enterTo="opacity-100" leave="transition duration-75" leaveTo="opacity-0">
        <Menu.Items className="absolute right-0 z-40 mt-2 w-60 rounded-2xl border border-line bg-surface p-2 shadow-xl focus:outline-none">
          <p className="truncate px-3 py-2 text-sm text-muted">{user.email}</p>
          {items.map(([to, label, Icon]) => (
            <Menu.Item key={to}>{({ active }) => <Link to={to} className={row(active)}><Icon aria-hidden="true" /> {label}</Link>}</Menu.Item>
          ))}
          <div className="my-1 border-t border-line" />
          <Menu.Item>{({ active }) => <button type="button" className={row(active)} onClick={() => { logout(); navigate('/'); }}><FiLogOut aria-hidden="true" /> Sign out</button>}</Menu.Item>
        </Menu.Items>
      </Transition>
    </Menu>
  );
};

const NAV = [['/products', 'Shop'], ['/routine', 'Routine finder'], ['/help', 'Help']];

const Navbar = ({ onOpenSettings, searchRef, searchOpen, setSearchOpen }) => {
  const { itemCount } = useCart();
  const { wishlistItems } = useWishlist();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-page/90 backdrop-blur-lg">
      <div className={`wrap flex items-center gap-2 transition-[height] duration-200 lg:gap-4 ${scrolled ? 'h-14 lg:h-16' : 'h-16 lg:h-[4.5rem]'}`}>
        <Link to="/" aria-label={`${STORE.name} home`} className={`mr-auto shrink-0 rounded-lg transition-transform duration-200 lg:mr-2 ${scrolled ? 'scale-95' : ''}`}><Logo /></Link>

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center">
            {NAV.map(([to, label]) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center whitespace-nowrap rounded-xl px-2 font-medium lg:px-3 hover:bg-subtle ${isActive ? 'text-rose underline decoration-2 underline-offset-8' : ''}`
                  }
                >
                  {/* Tablets get the short name, so the whole menu fits */}
                  {label === 'Routine finder' ? <>Routine<span className="max-lg:sr-only">&nbsp;finder</span></> : label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mx-auto hidden w-full max-w-md lg:block"><SearchBox inputRef={searchRef} /></div>

        <div className="flex items-center">
          <button type="button" onClick={() => setSearchOpen(true)} aria-label="Search" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-subtle lg:hidden">
            <FiSearch className="h-6 w-6" aria-hidden="true" />
          </button>
          <button type="button" onClick={onOpenSettings} aria-label="Display settings" title="Display settings" className="hidden h-11 w-11 place-items-center rounded-xl hover:bg-subtle sm:grid md:hidden lg:grid">
            <FiMoon className="h-6 w-6" aria-hidden="true" />
          </button>
          <IconLink to="/wishlist" icon={FiHeart} label="Wishlist" count={wishlistItems.length} className="hidden md:flex" />
          <IconLink to="/cart" icon={FiShoppingBag} label="Cart" text="Cart" count={itemCount} className="max-xl:mr-1 xl:[&>span:last-child]:ml-1" />
          <AccountMenu />
        </div>
      </div>

      <Drawer open={searchOpen} onClose={() => setSearchOpen(false)} title="Search">
        <SearchBox inline autoFocus onDone={() => setSearchOpen(false)} />
      </Drawer>
    </header>
  );
};

// Phones get the main places at thumb height. Hidden while checking out, so nothing pulls attention away.
export const BottomNav = () => {
  const { user } = useAuth();
  const { wishlistItems } = useWishlist();
  const { pathname } = useLocation();
  // These pages have their own bar with the next step in the same place
  if (pathname === '/checkout' || pathname === '/cart' || pathname.startsWith('/product/')) return null;

  const tabs = [
    ['/', 'Home', FiHome],
    ['/products', 'Shop', FiGrid],
    ['/routine', 'Routine', FiList],
    ['/wishlist', 'Wishlist', FiHeart, wishlistItems.length],
    user ? ['/profile', 'Account', FiUser] : ['/signin', 'Sign in', FiUser],
  ];
  return (
    <nav aria-label="Quick links" className="fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-30 rounded-full border border-line bg-surface/85 p-1 shadow-[0_8px_30px_rgb(42_16_32/0.18)] backdrop-blur-xl md:hidden">
      <ul className="grid grid-cols-5">
        {tabs.map(([to, label, Icon, count]) => (
          <li key={to}>
            <NavLink to={to} end={to === '/'} className={({ isActive }) => `flex h-[3.75rem] flex-col items-center justify-center gap-0.5 rounded-full text-xs font-medium transition-colors duration-150 ${isActive ? 'bg-rose-soft font-semibold text-rose' : 'text-ink'}`}>
              <>
                  <span className="relative"><Icon className="h-6 w-6" aria-hidden="true" /><Badge count={count} /></span>
                  {label}
              </>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default Navbar;
