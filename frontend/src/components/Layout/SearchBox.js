import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FiClock, FiCornerDownLeft, FiSearch, FiX } from 'react-icons/fi';
import { productService } from '../../services/productService';
import { recentSearches } from '../../hooks/useRecent';
import { formatPrice } from '../../utils/helpers';
import { STEPS } from '../../utils/routine';
import ProductImage, { tintOf } from '../UI/ProductImage';
import { Spinner } from '../UI/Button';

const IDEAS = ['sunscreen', 'rosewater', 'dry', 'hair oil'];

// Suggests products while you type. Arrow keys move, Enter opens, Escape closes.
const SearchBox = ({ onDone, inline, inputRef, autoFocus }) => {
  const [term, setTerm] = useState('');
  const [found, setFound] = useState({ term: '', products: [], total: 0 });
  const [state, setState] = useState('idle');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef(null);
  const listId = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const query = term.trim();

  // Show the current search when someone lands on results
  useEffect(() => {
    if (location.pathname === '/products') setTerm(new URLSearchParams(location.search).get('keyword') || '');
    else setTerm('');
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    setActive(-1);
    if (query.length < 2) {
      setState('idle');
      return undefined;
    }
    setState('loading');
    let stale = false;
    const timer = setTimeout(() => {
      productService
        .getProducts({ keyword: query, limit: 5, sort: 'popular' })
        .then(({ data, total }) => {
          if (stale) return;
          setFound({ term: query, products: data, total });
          setState('ready');
        })
        .catch(() => !stale && setState('error'));
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const outside = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);

  const go = (to) => {
    setOpen(false);
    onDone?.();
    navigate(to);
  };
  const searchFor = (text) => {
    if (!text.trim()) return;
    recentSearches.add(text.trim());
    go(`/products?keyword=${encodeURIComponent(text.trim())}`);
  };

  const recent = recentSearches.list();
  const options =
    query.length < 2
      ? (recent.length ? recent : IDEAS).map((text) => ({ key: text, text, run: () => searchFor(text) }))
      : state === 'ready'
        ? [
            ...STEPS.filter((s) => s.label.toLowerCase().startsWith(query.toLowerCase())).map((step) => ({
              key: step.key, step, run: () => go(`/products?step=${step.key}`),
            })),
            ...found.products.map((product) => ({ key: product._id, product, run: () => { recentSearches.add(query); go(`/product/${product._id}`); } })),
            ...(found.total > found.products.length ? [{ key: 'all', all: true, run: () => searchFor(query) }] : []),
          ]
        : [];

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (options.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + options.length + (a < 0 && e.key === 'ArrowUp' ? 1 : 0)) % options.length);
    } else if (e.key === 'Escape' && open && !inline) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active >= 0 && options[active]) options[active].run();
      else searchFor(term);
    }
  };

  const showPanel = inline || open;

  return (
    <div ref={box} className="relative w-full">
      <form role="search" onSubmit={(e) => { e.preventDefault(); searchFor(term); }}>
        <FiSearch className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoFocus={autoFocus} // eslint-disable-line jsx-a11y/no-autofocus
          role="combobox"
          aria-label="Search products"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          placeholder="Search products or ingredients"
          value={term}
          onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="control !pl-11 !pr-11"
        />
        {term && (
          <button type="button" aria-label="Clear search" onClick={() => { setTerm(''); box.current.querySelector('input').focus(); }} className="absolute right-1 top-0.5 grid h-11 w-11 place-items-center rounded-lg text-muted hover:text-ink">
            <FiX className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </form>

      {showPanel && (
        <div className={inline ? 'mt-3' : 'absolute inset-x-0 top-full z-40 mt-2 rounded-2xl border border-line bg-surface p-2 shadow-xl'}>
          {query.length < 2 && (
            <div className="flex items-center justify-between px-3 py-1.5 text-sm text-muted">
              <span>{recent.length ? 'Recent searches' : 'Try searching for'}</span>
              {recent.length > 0 && (
                <button type="button" className="rounded px-1 font-medium text-rose hover:underline" onClick={() => { recentSearches.clear(); setActive(-1); setTerm(''); box.current.querySelector('input').focus(); setState('cleared'); }}>
                  Clear
                </button>
              )}
            </div>
          )}
          {state === 'loading' && <p className="flex items-center gap-2 px-3 py-3 text-muted"><Spinner /> Searching</p>}
          {state === 'error' && <p className="px-3 py-3 text-danger">Suggestions did not load. Press Enter to search.</p>}
          {state === 'ready' && query.length >= 2 && !options.length && (
            <p className="px-3 py-3 text-muted">Nothing matches “{query}”. Check the spelling or try a shorter word.</p>
          )}
          <ul id={listId} role="listbox" aria-label="Search suggestions">
            {options.map((o, i) => (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <li
                key={o.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onClick={o.run}
                onPointerMove={() => setActive(i)}
                className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 ${i === active ? 'bg-subtle' : ''}`}
              >
                {o.text && <><FiClock className={`h-4 w-4 shrink-0 text-muted ${recent.length ? '' : 'hidden'}`} aria-hidden="true" />{o.text}</>}
                {o.step && <><span className={`grid h-7 w-7 place-items-center rounded-lg text-sm font-semibold ${o.step.block}`}>{o.step.number}</span>All “{o.step.label}” products</>}
                {o.product && (
                  <>
                    <span className={`h-12 w-10 shrink-0 overflow-hidden rounded-lg ${tintOf(o.product.category)}`}><ProductImage src={o.product.image} className="h-full w-full" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate">{o.product.title}</span><span className="block text-sm text-muted">{o.product.brand}</span></span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(o.product.price)}</span>
                  </>
                )}
                {o.all && <span className="flex items-center gap-2 font-medium text-rose"><FiCornerDownLeft aria-hidden="true" /> See all {found.total} results</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default SearchBox;
