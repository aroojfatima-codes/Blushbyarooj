import React from 'react';
import { Link } from 'react-router-dom';
import { FiMail, FiMapPin, FiPhone } from 'react-icons/fi';
import { STORE } from '../../utils/constants';
import Logo from './Logo';

const GROUPS = [
  ['Shop', [['/products', 'All products'], ['/routine', 'Routine finder'], ['/products?onSale=true', 'Offers'], ['/products?isNewArrival=true', 'New in']]],
  ['Help', [['/help#delivery', 'Delivery'], ['/help#returns', 'Returns'], ['/help', 'All questions'], ['/contact', 'Contact us']]],
  ['About', [['/about', 'Our story'], ['/help#privacy', 'Privacy']]],
];

const Footer = ({ onOpenSettings }) => (
  <footer className="mt-16 border-t border-line bg-subtle pb-40 md:pb-0">
    <div className="wrap grid gap-10 py-12 lg:grid-cols-[1.3fr_2fr]">
      <div>
        <Logo />
        <address className="mt-5 space-y-1 not-italic">
          <a className="flex min-h-[44px] items-center gap-3 hover:text-rose hover:underline" href={`tel:${STORE.phone.replace(/\s/g, '')}`}><FiPhone aria-hidden="true" /> {STORE.phone}</a>
          <a className="flex min-h-[44px] items-center gap-3 hover:text-rose hover:underline" href={`mailto:${STORE.email}`}><FiMail aria-hidden="true" /> {STORE.email}</a>
          <p className="flex min-h-[44px] items-center gap-3"><FiMapPin className="shrink-0" aria-hidden="true" /> {STORE.address}</p>
        </address>
      </div>
      <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
        {GROUPS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2 className="mb-1 font-semibold">{title}</h2>
            <ul>
              {links.map(([to, label]) => (
                <li key={to}><Link to={to} className="inline-flex min-h-[40px] items-center text-muted hover:text-rose hover:underline">{label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </div>
    <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line py-4 text-sm text-muted">
      <p>© {new Date().getFullYear()} {STORE.name}</p>
      <button type="button" onClick={onOpenSettings} className="min-h-[44px] font-medium text-ink underline underline-offset-4 hover:text-rose">Dark mode and text size</button>
    </div>
  </footer>
);

export default Footer;
