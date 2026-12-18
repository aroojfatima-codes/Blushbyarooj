import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiSliders, FiX } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { productService } from '../services/productService';
import { useAsync } from '../hooks/useAsync';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatPrice, plural } from '../utils/helpers';
import { SKIN_TYPES, SORTS } from '../utils/constants';
import { STEPS } from '../utils/routine';
import Button from '../components/UI/Button';
import { Drawer } from '../components/UI/Dialog';
import { LoadError } from '../components/UI/Alert';
import { EmptyState } from '../components/UI/Bits';
import { ProductGrid } from '../components/UI/ProductCard';

const PRICES = [
  ['', '1000', 'Under Rs 1,000'],
  ['1000', '2000', 'Rs 1,000 to 2,000'],
  ['2000', '3000', 'Rs 2,000 to 3,000'],
  ['3000', '', 'Over Rs 3,000'],
];
const FLAGS = { inStock: 'In stock', onSale: 'On offer', isNewArrival: 'New in', isBestSeller: 'Best sellers' };
const LISTS = ['category', 'brand', 'skinType'];
const list = (value) => (value ? value.split(',') : []);

// The address bar holds every filter. Back undoes the last one, and a link shares the exact view.
const useFilters = () => {
  const [params, setParams] = useSearchParams();
  const get = (key) => params.get(key) || '';

  const change = (changes) => {
    const next = new URLSearchParams(params);
    if (!('page' in changes)) next.delete('page');
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next, { preventScrollReset: true });
  };
  const toggle = (key, value) => {
    const now = list(get(key));
    change({ [key]: (now.includes(value) ? now.filter((v) => v !== value) : [...now, value]).join(',') });
  };

  const step = STEPS.find((s) => s.key === get('step'));
  const { minPrice, maxPrice } = { minPrice: get('minPrice'), maxPrice: get('maxPrice') };
  const chips = [
    get('keyword') && { key: 'keyword', label: `“${get('keyword')}”`, remove: () => change({ keyword: '' }) },
    step && { key: 'step', label: `Step ${step.number}: ${step.label}`, remove: () => change({ step: '' }) },
    ...LISTS.flatMap((key) => list(get(key)).map((v) => ({ key: key + v, label: key === 'skinType' ? `${v} skin` : v, remove: () => toggle(key, v) }))),
    (minPrice || maxPrice) && {
      key: 'price',
      label: !minPrice ? `Under ${formatPrice(maxPrice)}` : !maxPrice ? `Over ${formatPrice(minPrice)}` : `${formatPrice(minPrice)} to ${formatPrice(maxPrice)}`,
      remove: () => change({ minPrice: '', maxPrice: '' }),
    },
    get('minRating') && { key: 'rating', label: `${get('minRating')} stars and up`, remove: () => change({ minRating: '' }) },
    ...Object.entries(FLAGS).map(([key, label]) => get(key) && { key, label, remove: () => change({ [key]: '' }) }),
  ].filter(Boolean);

  const query = { sort: get('sort') || 'popular', pageNumber: get('page') || 1 };
  ['keyword', ...LISTS, 'minPrice', 'maxPrice', 'minRating', ...Object.keys(FLAGS)].forEach((k) => get(k) && (query[k] = get(k)));
  if (step) query.subCategory = step.subs.join(',');

  return { get, change, toggle, chips, step, query, clear: () => setParams(get('sort') ? { sort: get('sort') } : {}) };
};

const Group = ({ title, children }) => (
  <fieldset className="border-b border-line py-5 first:pt-0 last:border-0">
    <legend className="float-left mb-2 w-full font-semibold">{title}</legend>
    <div className="clear-both">{children}</div>
  </fieldset>
);

const Check = ({ type = 'checkbox', children, count, ...props }) => (
  <label className="flex min-h-[40px] cursor-pointer items-center gap-3 rounded-lg hover:text-rose">
    <input type={type} className={type === 'radio' ? 'radio' : 'check'} {...props} />
    <span className="flex-1">{children}</span>
    {count !== undefined && <span className="text-sm text-muted">{count}</span>}
  </label>
);

const Filters = ({ filters, facets }) => {
  const { get, change, toggle, step } = filters;
  const id = React.useId();
  return (
    <div>
      <Group title="Routine step">
        <div className="space-y-1">
          {STEPS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={step?.key === s.key}
              onClick={() => change({ step: step?.key === s.key ? '' : s.key })}
              className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-subtle ${step?.key === s.key ? 'bg-rose-soft font-semibold' : ''}`}
            >
              <span className={`grid h-7 w-7 place-items-center rounded-lg text-sm font-semibold ${s.block}`}>{s.number}</span>
              <span className="flex-1">{s.label}</span>
              {step?.key === s.key && <FiX aria-hidden="true" />}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Availability and offers">
        {Object.entries(FLAGS).map(([key, label]) => (
          <Check key={key} checked={get(key) === 'true'} onChange={(e) => change({ [key]: e.target.checked && 'true' })}>{label}</Check>
        ))}
      </Group>
      <Group title="Skin type">
        {SKIN_TYPES.map(({ value, feels }) => (
          <Check key={value} checked={list(get('skinType')).includes(value)} onChange={() => toggle('skinType', value)}>
            <span className="block py-1 leading-tight">{value}<span className="block text-sm text-muted">{feels}</span></span>
          </Check>
        ))}
      </Group>
      <Group title="Price">
        <Check type="radio" name={`${id}-price`} checked={!get('minPrice') && !get('maxPrice')} onChange={() => change({ minPrice: '', maxPrice: '' })}>Any price</Check>
        {PRICES.map(([min, max, label]) => (
          <Check key={label} type="radio" name={`${id}-price`} checked={get('minPrice') === min && get('maxPrice') === max} onChange={() => change({ minPrice: min, maxPrice: max })}>{label}</Check>
        ))}
      </Group>
      <Group title="Rating">
        {[['', 'Any rating'], ['4', '4 stars and up'], ['3', '3 stars and up']].map(([value, label]) => (
          <Check key={label} type="radio" name={`${id}-rating`} checked={get('minRating') === value} onChange={() => change({ minRating: value })}>{label}</Check>
        ))}
      </Group>
      {[['category', 'Category', facets?.categories], ['brand', 'Brand', facets?.brands]].map(([key, title, options]) =>
        options?.length ? (
          <Group key={key} title={title}>
            {options.map(({ _id, count }) => <Check key={_id} count={count} checked={list(get(key)).includes(_id)} onChange={() => toggle(key, _id)}>{_id}</Check>)}
          </Group>
        ) : null
      )}
    </div>
  );
};

const Pagination = ({ page, pages, onChange }) => {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages of products" className="mt-12 flex items-center justify-center gap-1.5">
      <Button variant="secondary" size="sm" icon={FiChevronLeft} disabled={page <= 1} onClick={() => onChange(page - 1)}><span className="sr-only sm:not-sr-only">Previous</span></Button>
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined} className={`h-11 min-w-[2.75rem] rounded-xl font-semibold ${n === page ? 'bg-ink text-page' : 'hover:bg-subtle'}`}>{n}</button>
      ))}
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}><span className="sr-only sm:not-sr-only">Next</span><FiChevronRight className="h-5 w-5" aria-hidden="true" /></Button>
    </nav>
  );
};

const Products = () => {
  const filters = useFilters();
  const { get, change, chips, step, query, clear } = filters;
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const key = JSON.stringify(query);
  const { data, error, loading, reload } = useAsync(() => productService.getProducts(query), [key]);
  const facets = useAsync(
    () => Promise.all([productService.getCategories(), productService.getBrands()]).then(([c, b]) => ({ categories: c.data, brands: b.data })),
    []
  );

  const oneCategory = list(get('category')).length === 1 && get('category');
  const title = get('keyword') ? `Results for “${get('keyword')}”` : step ? `Step ${step.number}: ${step.label}` : oneCategory || (get('onSale') ? 'Offers' : 'All products');
  usePageTitle(title);

  const page = Number(get('page')) || 1;
  useEffect(() => {
    // Braces matter: new Chrome returns a promise here, and React would treat it as a cleanup
    window.scrollTo(0, 0);
  }, [page]);

  const total = data?.total ?? 0;
  const busy = loading && data;

  return (
    <div className="wrap pt-6 lg:pt-10">
      <h1 className="title">{title}</h1>
      <p className="mt-1 text-muted">{step ? `${step.does}. ${step.when}.` : 'Skincare, hair and body care, delivered across Pakistan.'}</p>

      <div className="mt-6 lg:grid lg:grid-cols-[16.5rem_1fr] lg:gap-10">
        <aside aria-label="Filters" className="hidden lg:block">
          <Filters filters={filters} facets={facets.data} />
        </aside>

        <div className="min-w-0">
          <div className="sticky top-16 z-20 -mx-4 flex items-center gap-3 border-b border-line bg-page/90 px-4 py-2.5 backdrop-blur-lg lg:bg-transparent lg:backdrop-blur-none sm:mx-0 sm:px-0 lg:static lg:border-0 lg:pb-3 lg:pt-0">
            <Button variant="secondary" size="sm" icon={FiSliders} onClick={() => setOpen(true)} className="min-h-[44px] lg:hidden">
              Filters{chips.length > 0 && ` (${chips.length})`}
            </Button>
            <p role="status" className="hidden text-muted sm:block">{loading && !data ? 'Loading products' : busy ? 'Updating' : error ? '' : `${plural(total, 'product')}`}</p>
            <label className="ml-auto flex min-w-0 items-center gap-2">
              <span className="hidden shrink-0 text-muted sm:inline">Sort by</span>
              <select aria-label="Sort by" className="select !min-h-[44px] !py-2" value={get('sort') || 'popular'} onChange={(e) => change({ sort: e.target.value === 'popular' ? '' : e.target.value })}>
                {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>

          {/* One tap to any step, without opening the filters */}
          <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:hidden" role="group" aria-label="Routine step">
            {[{ key: '', label: 'All' }, ...STEPS].map((s) => {
              const on = (step?.key || '') === s.key;
              return (
                <button key={s.key} type="button" aria-pressed={on} onClick={() => change({ step: s.key })} className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 font-medium transition-colors ${on ? 'bg-ink text-page' : 'bg-subtle hover:bg-line'}`}>
                  {s.number && <span aria-hidden="true" className={`-ml-1.5 grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${s.block}`}>{s.number}</span>}{s.label}
                </button>
              );
            })}
          </div>

          {chips.length > 0 && (
            <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2 py-3">
              {chips.map((chip) => (
                <li key={chip.key}>
                  <button type="button" onClick={chip.remove} aria-label={`Remove filter ${chip.label}`} className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-rose-soft px-4 text-sm font-medium hover:bg-line">
                    {chip.label} <FiX aria-hidden="true" />
                  </button>
                </li>
              ))}
              <li><button type="button" onClick={clear} className="link min-h-[40px] px-2 text-sm">Clear all</button></li>
            </ul>
          )}

          <p className="pb-1 pt-3 text-sm text-muted sm:hidden">{!loading && !error && plural(total, 'product')}</p>

          <div className={`pt-3 transition-opacity ${busy ? 'opacity-50' : ''}`} aria-busy={loading}>
            {error ? (
              <LoadError error={error} onRetry={reload} title="Products did not load" />
            ) : !loading && !total && !chips.length ? (
              // No filters are on, so the shop itself is empty
              <EmptyState image="/images/products/generic.svg" title="No products in the shop yet" action="Check again" onAction={reload} secondary={isAdmin && <Button variant="secondary" to="/admin?tab=products">Add a product</Button>}>
                {process.env.NODE_ENV === 'development' ? 'The database is empty. Run “npm run seed” in the project folder to load the demo products, then check again.' : 'We are stocking the shelves. Please come back soon.'}
              </EmptyState>
            ) : !loading && !total ? (
              <EmptyState image="/images/products/generic.svg" title="Nothing matches all of that" action="Clear all filters" onAction={clear} secondary={<Button variant="secondary" to="/routine">Use the routine finder</Button>}>
                {get('keyword') ? 'Check the spelling, or search for an ingredient such as “niacinamide”. You can also remove a filter above.' : 'Remove one of the filters above to see more products.'}
              </EmptyState>
            ) : (
              <ProductGrid products={data?.data || []} loading={!data} count={9} headingLevel="h2" className="grid-cols-2 md:grid-cols-3" />
            )}
          </div>
          {!error && <Pagination page={page} pages={data?.pages || 0} onChange={(n) => change({ page: n > 1 ? String(n) : '' })} />}
        </div>
      </div>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        side="bottom"
        footer={
          <>
            <Button variant="secondary" onClick={clear} disabled={!chips.length}>Clear</Button>
            <Button className="flex-1" onClick={() => setOpen(false)} loading={loading}>Show {plural(total, 'product')}</Button>
          </>
        }
      >
        <Filters filters={filters} facets={facets.data} />
      </Drawer>
    </div>
  );
};

export default Products;
