import React from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiRotateCcw, FiTruck } from 'react-icons/fi';
import { productService } from '../services/productService';
import { useAsync } from '../hooks/useAsync';
import { usePageTitle } from '../hooks/usePageTitle';
import { recentlyViewed } from '../hooks/useRecent';
import { useCart } from '../context/CartContext';
import { formatPrice, plural } from '../utils/helpers';
import { SKIN_TYPES, STORE } from '../utils/constants';
import { STEPS } from '../utils/routine';
import Button from '../components/UI/Button';
import { LoadError } from '../components/UI/Alert';
import ProductImage, { tintOf } from '../components/UI/ProductImage';
import { ProductGrid } from '../components/UI/ProductCard';

// "Arooj" means ascent. The five steps of a routine rise in the order they go on.
const HEIGHTS = ['h-24 lg:h-32', 'h-32 lg:h-44', 'h-40 lg:h-[15.5rem]', 'h-48 lg:h-80', 'h-56 lg:h-[24.5rem]'];

const Staircase = () => (
  <ol className="flex items-end" aria-label="Shop by routine step">
    {STEPS.map((step, i) => (
      <li key={step.key} className="min-w-0 flex-1 animate-rise" style={{ animationDelay: `${i * 90}ms` }}>
        <Link to={`/products?step=${step.key}`} className="group block focus-visible:relative focus-visible:z-10">
          <img
            src={step.image}
            alt=""
            width="400"
            height="480"
            className="relative mx-auto -mb-[7.8%] w-[112%] max-w-none -translate-x-[5%] transition-transform duration-300 ease-out group-hover:-translate-y-3 group-hover:-translate-x-[5%] sm:-mb-[5.6%] sm:w-4/5 sm:translate-x-0 sm:group-hover:translate-x-0 lg:-mb-3 lg:w-[68%] lg:max-w-[11rem]"
          />
          <span className={`flex flex-col px-2 pt-4 sm:px-4 lg:px-5 ${HEIGHTS[i]} ${step.block}`}>
            <span className="font-display text-2xl font-bold leading-none sm:text-4xl">{step.number}</span>
            <span className="mt-1 text-[0.7rem] font-semibold leading-tight xs:text-xs sm:text-base lg:text-lg">{step.label}</span>
            <span className="mt-0.5 hidden text-sm leading-snug lg:block">{step.does}</span>
          </span>
        </Link>
      </li>
    ))}
  </ol>
);

const Hero = () => (
  <section className="relative overflow-hidden bg-rose-soft">
    <div className="wrap relative lg:min-h-[48rem] lg:pt-10">
      <div className="relative z-10 pb-4 pt-9 sm:pt-12 lg:w-[56%] lg:py-0">
        <h1 className="font-display text-[2.5rem] font-bold leading-[1.05] sm:text-6xl xl:text-[4.5rem]">Good skin is a short climb</h1>
        <p className="mt-4 max-w-md text-lg lg:max-w-[26rem]">Five steps, always in the same order. Pick a step to shop it, or let us build the whole routine for you.</p>
        <div className="mt-6 flex flex-col gap-3 xs:flex-row">
          <Button to="/routine" size="lg">Find my routine</Button>
          <Button to="/products" size="lg" variant="secondary">Shop all</Button>
        </div>
      </div>
    </div>
    <div className="lg:absolute lg:inset-x-0 lg:bottom-0"><div className="lg:mx-auto lg:max-w-[96rem]"><Staircase /></div></div>
  </section>
);

const SectionHead = ({ title, to, link }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
    <h2 className="heading">{title}</h2>
    {to && <Link to={to} className="inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-rose hover:underline">{link} <FiArrowRight aria-hidden="true" /></Link>}
  </div>
);

const SkinTypes = () => (
  <section className="wrap mt-14 lg:mt-20">
    <div className="rounded-3xl bg-pista p-5 sm:p-8 lg:p-10">
      <h2 className="heading">An hour after washing, how does your face feel?</h2>
      <p className="mt-1 max-w-xl text-pista-ink">That one answer tells you your skin type. Choose it and see five products that suit you.</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {SKIN_TYPES.map(({ value, feels }) => (
          <li key={value}>
            <Link to={`/routine?skin=${value}`} className="group flex h-full items-center justify-between gap-3 rounded-2xl bg-surface p-4 hover:text-rose lg:flex-col lg:items-start lg:p-5">
              <span><span className="block font-medium leading-snug">{feels}</span><span className="mt-1 block text-sm text-muted">{value} skin</span></span>
              <FiArrowRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

const Bestsellers = () => {
  const { data, error, loading, reload } = useAsync(() => productService.getBestsellerProducts().then((r) => r.data), []);
  return (
    <section className="wrap mt-14 lg:mt-20">
      <SectionHead title="Best sellers" to="/products?isBestSeller=true" link="See all best sellers" />
      {error ? <LoadError error={error} onRetry={reload} title="Best sellers did not load" /> : <ProductGrid products={data || []} loading={!data && loading} />}
    </section>
  );
};

const Categories = () => {
  const { data } = useAsync(() => productService.getCategories().then((r) => r.data), []);
  if (!data?.length) return null;
  return (
    <section className="wrap mt-14 lg:mt-20">
      <SectionHead title="Shop by category" to="/products" link="See everything" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {data.slice(0, 8).map(({ _id, count, image }) => (
          <li key={_id}>
            <Link to={`/products?category=${encodeURIComponent(_id)}`} className={`group flex h-full flex-col items-center overflow-hidden rounded-2xl px-2 pb-4 pt-3 text-center sm:flex-row sm:gap-1 sm:p-3 sm:text-left ${tintOf(_id)}`}>
              <ProductImage src={image} className="h-28 w-auto shrink-0 transition-transform duration-300 group-hover:-translate-y-1" />
              <span className="min-w-0"><span className="block font-semibold leading-tight group-hover:underline">{_id}</span><span className="text-sm">{plural(count, 'product')}</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

const RecentlyViewed = () => {
  const ids = recentlyViewed.list().slice(0, 4);
  const { data } = useAsync(() => (ids.length ? productService.getProducts({ ids: ids.join(',') }).then((r) => r.data) : Promise.resolve([])), []);
  if (!data?.length) return null;
  const inOrder = ids.map((id) => data.find((p) => p._id === id)).filter(Boolean);
  return (
    <section className="wrap mt-14 lg:mt-20">
      <SectionHead title="You looked at these" />
      <ProductGrid products={inOrder} />
    </section>
  );
};

const CashIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></svg>
);

const GoodToKnow = () => {
  const { freeDeliveryFrom, standardFee, card } = useCart();
  const facts = [
    [FiTruck, `Free delivery from ${formatPrice(freeDeliveryFrom)}`, `${formatPrice(standardFee)} below that. Arrives in ${STORE.deliveryTime}.`, '/help#delivery', 'Delivery details'],
    [CashIcon, card.enabled ? 'Pay by card or in cash' : 'Pay when it arrives', card.enabled ? 'Pay online now, or give the courier cash when it arrives.' : 'Cash on delivery, anywhere in Pakistan. No card needed.', '/help#payment', 'How paying works'],
    [FiRotateCcw, 'Changed your mind?', 'Cancel in one tap until your order ships.', '/help#returns', 'Cancelling and returns'],
  ];
  return (
    <section className="wrap mt-14 lg:mt-20" aria-label="Delivery, payment and returns">
      <ul className="grid gap-6 border-t border-line pt-8 md:grid-cols-3 md:gap-8">
        {facts.map(([Icon, title, body, to, link]) => (
          <li key={title} className="flex gap-4">
            <Icon className="mt-0.5 h-6 w-6 shrink-0 text-rose" aria-hidden="true" />
            <div><h2 className="font-semibold">{title}</h2><p className="text-muted">{body}</p><Link to={to} className="link mt-1 inline-flex min-h-[32px] items-center">{link}</Link></div>
          </li>
        ))}
      </ul>
    </section>
  );
};

const Home = () => {
  usePageTitle();
  return (
    <>
      <Hero />
      <SkinTypes />
      <Bestsellers />
      <Categories />
      <RecentlyViewed />
      <GoodToKnow />
    </>
  );
};

export default Home;
