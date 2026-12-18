import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { productService } from '../services/productService';
import { useAsync } from '../hooks/useAsync';
import { usePageTitle } from '../hooks/usePageTitle';
import { useCart } from '../context/CartContext';
import { formatPrice, plural } from '../utils/helpers';
import { SKIN_TYPES } from '../utils/constants';
import { pickFor, STEPS } from '../utils/routine';
import { useMyRoutine } from '../hooks/useMyRoutine';
import { notify } from '../utils/notify';
import DailyRoutine from '../components/Routine/DailyRoutine';
import Button from '../components/UI/Button';
import { LoadError } from '../components/UI/Alert';
import ProductImage, { tintFor } from '../components/UI/ProductImage';
import { Price } from '../components/UI/Bits';

const Routine = () => {
  usePageTitle('Routine finder');
  const [params, setParams] = useSearchParams();
  const skin = SKIN_TYPES.find((s) => s.value === params.get('skin'))?.value;
  const { addManyToCart, quantityOf } = useCart();
  const subs = STEPS.flatMap((s) => s.subs).join(',');
  const { data, error, loading, reload } = useAsync(() => productService.getProducts({ subCategory: subs, limit: 100 }).then((r) => r.data), []);
  const [chosen, setChosen] = useState({});
  const [skipped, setSkipped] = useState({});
  const results = useRef(null);
  const daily = useMyRoutine();
  const navigate = useNavigate();

  // On small screens the answer lands below the question, so bring it into view
  const choose = (value) => {
    setParams({ skin: value }, { replace: true });
    if (window.innerWidth < 1024) setTimeout(() => results.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  useEffect(() => {
    setChosen({});
    setSkipped({});
  }, [skin]);

  const rows = useMemo(
    () => (data && skin ? STEPS.map((step) => ({ step, options: pickFor(data, step, skin) })).filter((r) => r.options.length) : []),
    [data, skin]
  );
  const pickOf = ({ step, options }) => options.find((o) => o._id === chosen[step.key]) || options[0];
  const picks = rows.filter((r) => !skipped[r.step.key]).map(pickOf);
  const keep = () => {
    daily.save(skin, rows.filter((r) => !skipped[r.step.key]).map((r) => ({ step: r.step.key, product: pickOf(r) })));
    setParams({}, { replace: true });
    window.scrollTo(0, 0);
    notify('Routine saved. Tick off each step as you use it.');
  };
  const stop = () => {
    const before = daily.routine;
    daily.remove();
    notify('Routine removed', { action: 'Undo', onAction: () => { daily.restore(before); navigate('/routine'); }, id: 'routine' });
  };
  const toAdd = picks.filter((p) => !quantityOf(p._id));

  // A saved routine opens ready to use. "Change routine" brings the question back.
  if (daily.routine && !skin && !params.get('change')) {
    return (
      <>
        <DailyRoutine daily={daily} />
        <section className="wrap mt-10">
          <h2 className="heading">What you use</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {daily.routine.picks.map((p) => {
              const s = STEPS.find((x) => x.key === p.step);
              return (
                <li key={p.step}>
                  <Link to={`/product/${p.id}`} className="group flex h-full items-center gap-4 rounded-3xl bg-subtle p-3 pr-5">
                    <span className={`h-24 w-20 shrink-0 overflow-hidden rounded-2xl ${s.block}`}><ProductImage src={p.image} className="h-full w-full" /></span>
                    <span><span className="block text-sm text-muted">Step {s.number}, {s.label}</span><span className="font-medium leading-snug group-hover:text-rose group-hover:underline">{p.title}</span></span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <button type="button" onClick={stop} className="link mt-5 min-h-[44px]">Remove my routine</button>
        </section>
      </>
    );
  }

  return (
    <div className="wrap pt-6 lg:pt-10">
      <h1 className="title">Find your routine</h1>
      <p className="mt-1 max-w-xl text-lg text-muted">Wash your face, wait an hour with nothing on it, then choose what you notice.</p>

      <fieldset className="mt-6">
        <legend className="sr-only">How does your skin feel an hour after washing?</legend>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5 lg:gap-3">
          {SKIN_TYPES.map(({ value, feels }) => (
            <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-rose ${skin === value ? 'border-rose bg-rose-soft' : 'border-field hover:border-ink'}`}>
              <input type="radio" name="skin" className="radio !ring-0" checked={skin === value} onChange={() => choose(value)} />
              <span><span className="block font-medium leading-snug">{feels}</span><span className="text-sm text-muted">{value} skin</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      {error && <div className="mt-8"><LoadError error={error} onRetry={reload} title="Products did not load" /></div>}

      {!skin && !error && (
        <ol className="mt-12 flex items-end" aria-label="The five steps">
          {STEPS.map((s, i) => (
            <li key={s.key} className={`min-w-0 flex-1 px-2 pt-3 sm:px-4 ${s.block}`} style={{ height: `${6 + i * 1.8}rem` }}>
              <span className="block font-display text-2xl font-bold sm:text-4xl">{s.number}</span>
              <span className="text-[0.7rem] font-semibold xs:text-xs sm:text-base">{s.label}</span>
              <span className="hidden text-sm md:block">{s.does}</span>
            </li>
          ))}
        </ol>
      )}

      {skin && !error && (
        <div ref={results} className="mt-10 grid items-start gap-8 lg:grid-cols-[1fr_20rem] lg:gap-12">
          <section>
            <h2 className="heading" aria-live="polite">Your routine for {skin.toLowerCase()} skin</h2>
            <p className="mt-1 text-muted">Use them in this order. Swap any product, or untick a step you do not need.</p>
            {loading && !data ? (
              <div role="status" className="mt-5 space-y-4">{STEPS.map((s) => <div key={s.key} className="skeleton h-36 !rounded-2xl" />)}<span className="sr-only">Loading products</span></div>
            ) : (
              <ol className="mt-5 space-y-4">
                {rows.map((row) => {
                  const { step, options } = row;
                  const product = pickOf(row);
                  const off = skipped[step.key];
                  return (
                    <li key={step.key} className={`flex overflow-hidden rounded-2xl border border-line ${off ? 'bg-subtle' : 'bg-surface'}`}>
                      <div className={`grid w-11 shrink-0 place-items-start justify-center pt-4 sm:w-16 ${step.block} ${off ? 'opacity-50' : ''}`}><span className="font-display text-2xl font-bold sm:text-4xl">{step.number}</span></div>
                      <div className="min-w-0 flex-1 p-3 sm:p-4">
                        <div className="flex items-center justify-between gap-3">
                          <p><span className="font-semibold">{step.label}</span> <span className="hidden text-sm text-muted sm:inline">{step.does}</span></p>
                          <label className="flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 text-sm font-medium">
                            <input type="checkbox" className="check" checked={!off} onChange={() => setSkipped((s) => ({ ...s, [step.key]: !off }))} />
                            Include<span className="sr-only"> step {step.number}, {step.label}</span>
                          </label>
                        </div>
                        {!off && (
                          <div className="mt-1 flex gap-3 sm:gap-4">
                            <div className={`h-28 w-[5.5rem] shrink-0 overflow-hidden rounded-xl ${tintFor(product)}`}><ProductImage src={product.image} className="h-full w-full" /></div>
                            <div className="min-w-0 flex-1">
                              <Link to={`/product/${product._id}`} className="font-medium leading-snug hover:text-rose hover:underline">{product.title}</Link>
                              <p className="text-sm text-muted">{product.brand}. {product.benefits.slice(0, 2).join(', ')}.</p>
                              <Price product={product} />
                              {quantityOf(product._id) > 0 && <p className="text-sm font-medium text-pista-ink">Already in your cart</p>}
                            </div>
                          </div>
                        )}
                        {!off && options.length > 1 && (
                          <label className="mt-3 block text-sm"><span className="text-muted">Swap for</span>
                            <select className="select mt-1 !min-h-[44px] !py-2" value={product._id} onChange={(e) => setChosen((c) => ({ ...c, [step.key]: e.target.value }))}>
                              {options.map((o) => <option key={o._id} value={o._id}>{o.title}, {formatPrice(o.price)}</option>)}
                            </select>
                          </label>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <aside className="panel p-5 lg:sticky lg:top-24" aria-label="Routine total">
            <h2 className="font-display text-2xl font-bold">{plural(picks.length, 'product')}</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {picks.map((p) => <li key={p._id} className="flex justify-between gap-3"><span className="min-w-0 truncate text-muted">{p.title}</span><span className="tabular-nums">{formatPrice(p.price)}</span></li>)}
            </ul>
            <p className="mt-3 flex items-baseline justify-between border-t border-line pt-3 font-semibold"><span>Total</span><span className="text-2xl tabular-nums">{formatPrice(picks.reduce((s, p) => s + p.price, 0))}</span></p>
            {picks.length > 0 && !toAdd.length ? (
              <Button full className="mt-4" to="/cart">All in your cart. View cart</Button>
            ) : (
              <Button full className="mt-4" disabled={!toAdd.length} onClick={() => addManyToCart(toAdd)}>{toAdd.length ? `Add ${plural(toAdd.length, 'product')} to cart` : 'Choose at least one step'}</Button>
            )}
            {picks.length > 0 && <Button full variant="secondary" className="mt-3" onClick={keep}>Save as my daily routine</Button>}
            <p className="mt-3 text-sm text-muted">New to skincare? Start with steps 1, 4 and 5. Add one new product a week, so you know what works.</p>
          </aside>
        </div>
      )}
    </div>
  );
};

export default Routine;
