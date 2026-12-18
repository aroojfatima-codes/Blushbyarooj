import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiEdit2, FiPlus, FiSearch, FiTrash2, FiUpload } from 'react-icons/fi';
import { productService } from '../services/productService';
import { orderService } from '../services/orderService';
import { storeService } from '../services/storeService';
import { useAsync } from '../hooks/useAsync';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { notify } from '../utils/notify';
import { awaitsPayment, formatDate, formatDateTime, formatPrice, orderNumber, plural } from '../utils/helpers';
import { CATEGORIES, ORDER_STATUSES, SKIN_TYPES, STORE, SUB_CATEGORIES } from '../utils/constants';
import { required } from '../utils/validators';
import Alert, { LoadError } from '../components/UI/Alert';
import Button from '../components/UI/Button';
import { Drawer, useConfirm } from '../components/UI/Dialog';
import { SelectField, TextArea, TextField } from '../components/UI/Field';
import ProductImage, { tintOf } from '../components/UI/ProductImage';
import { StatusBadge, StockNote } from '../components/UI/Bits';

const TABS = [['overview', 'Overview'], ['products', 'Products'], ['orders', 'Orders'], ['messages', 'Messages']];
const Rows = ({ n = 5 }) => <div role="status" className="space-y-3">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton h-20 !rounded-xl" />)}<span className="sr-only">Loading</span></div>;
const Thumb = ({ product }) => <span className={`h-16 w-[3.25rem] shrink-0 overflow-hidden rounded-lg ${tintOf(product.category)}`}><ProductImage src={product.image} className="h-full w-full" /></span>;

const Overview = ({ open }) => {
  const { data, error, reload } = useAsync(() => orderService.getStats().then((r) => r.data), []);
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Rows n={3} />;
  const waiting = (data.ordersByStatus.Pending || 0) + (data.ordersByStatus.Processing || 0);
  return (
    <div className="space-y-10">
      <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-3">
        {[['Sales, without cancelled orders', formatPrice(data.totalRevenue)], ['Orders', data.totalOrders], ['Products', data.totalProducts]].map(([label, value]) => (
          <div key={label}><dt className="text-muted">{label}</dt><dd className="text-3xl font-semibold tabular-nums">{value}</dd></div>
        ))}
      </dl>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-2xl font-bold">{waiting ? `${plural(waiting, 'order')} to pack` : 'Nothing to pack'}</h2>
          {data.awaitingPayment > 0 && <p className="mt-1 text-muted">{plural(data.awaitingPayment, 'more order')} waiting for a card payment. Do not pack {data.awaitingPayment === 1 ? 'it' : 'them'} yet.</p>}
          <ul className="mt-3 divide-y divide-line">
            {ORDER_STATUSES.map((s) => (
              <li key={s}><button type="button" onClick={() => open('orders', { status: s })} className="flex min-h-[48px] w-full items-center justify-between rounded-lg px-1 hover:bg-subtle"><StatusBadge status={s} /><span className="font-semibold tabular-nums">{data.ordersByStatus[s] || 0}</span></button></li>
            ))}
          </ul>
        </section>
        <section className="panel p-5">
          <h2 className="font-display text-2xl font-bold">Running low</h2>
          {data.lowStock.length ? (
            <ul className="mt-3 divide-y divide-line">
              {data.lowStock.map((p) => (
                <li key={p._id} className="flex items-center gap-3 py-2"><Thumb product={p} /><span className="min-w-0 flex-1">{p.title}<StockNote count={p.countInStock} /></span><Button size="sm" variant="secondary" onClick={() => open('products', { edit: p._id })}>Restock<span className="sr-only"> {p.title}</span></Button></li>
              ))}
            </ul>
          ) : <p className="mt-2 text-muted">Every product has more than 5 in stock.</p>}
        </section>
      </div>
    </div>
  );
};

const BLANK = { title: '', brand: STORE.name, description: '', price: '', originalPrice: '', countInStock: '', category: 'Face Care', subCategory: '', skinType: ['All'], image: '', volume: '', benefits: '', ingredients: '', howToUse: '', isFeatured: false, isBestSeller: false, isNewArrival: false };
const toForm = (p) => ({ ...BLANK, ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, p[k] ?? BLANK[k]])), originalPrice: p.originalPrice || '', benefits: (p.benefits || []).join(', '), ingredients: (p.ingredients || []).join(', ') });
const whole = (label, min) => (v) => (v === '' ? `Enter ${label}` : Number(v) >= min ? '' : `This must be ${min} or more`);
const RULES = {
  title: required('a product name'), brand: required('the brand'), description: required('a short description'), price: whole('a price', 1),
  originalPrice: (v, all) => (v && Number(v) <= Number(all.price) ? 'The old price must be higher than the price, or empty' : ''),
  countInStock: whole('how many are in stock', 0), image: (v) => (v ? '' : 'Add a product image'), skinType: (v) => (v.length ? '' : 'Choose at least one skin type'),
};
const commas = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

const ProductForm = ({ product, onSaved, onClose, setDirty }) => {
  const [start] = useState(() => (product ? toForm(product) : BLANK));
  const { values, field, setValue, submit, saving, formError, formRef, errors } = useForm(start, RULES);
  const [upload, setUpload] = useState({ busy: false, error: '' });
  const picker = useRef(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(start);
  useEffect(() => setDirty(dirty), [dirty, setDirty]);

  const save = submit(async (v) => {
    const body = { ...v, price: Number(v.price), originalPrice: v.originalPrice ? Number(v.originalPrice) : null, countInStock: Number(v.countInStock), subCategory: v.subCategory || null, benefits: commas(v.benefits), ingredients: commas(v.ingredients) };
    await (product ? productService.updateProduct(product._id, body) : productService.createProduct(body));
    notify(product ? `Saved ${v.title}` : `Added ${v.title} to the shop`);
    onSaved();
  });
  const choose = async (file) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return setUpload({ busy: false, error: 'That image is larger than 2 MB. Choose a smaller one.' });
    setUpload({ busy: true, error: '' });
    try {
      setValue('image', (await productService.uploadImage(file)).data.url);
      setUpload({ busy: false, error: '' });
    } catch (e) {
      setUpload({ busy: false, error: e.message });
    }
  };
  const toggleSkin = (type) => setValue('skinType', values.skinType.includes(type) ? values.skinType.filter((t) => t !== type) : [...values.skinType, type]);

  return (
    <form ref={formRef} onSubmit={save} noValidate className="space-y-5">
      {formError && <Alert title="Not saved">{formError}</Alert>}
      <TextField label="Product name" maxLength={100} {...field('title')} />
      <TextField label="Brand" {...field('brand')} />
      <TextArea label="Description" rows={3} maxLength={2000} {...field('description')} />
      <div>
        <p className="mb-1.5 font-medium">Image</p>
        <div className="flex items-center gap-4">
          <span className="h-28 w-[5.8rem] shrink-0 overflow-hidden rounded-xl bg-rose-soft">{values.image && <ProductImage src={values.image} alt="Preview" className="h-full w-full" />}</span>
          <div>
            <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" tabIndex={-1} aria-label="Choose an image" onChange={(e) => { choose(e.target.files[0]); e.target.value = ''; }} />
            <Button size="sm" variant="secondary" icon={FiUpload} loading={upload.busy} loadingText="Uploading" onClick={() => picker.current.click()}>{values.image ? 'Change image' : 'Upload image'}</Button>
            <p className="mt-1.5 text-sm text-muted">JPG, PNG, WebP or GIF, up to 2 MB</p>
            {upload.error && <p role="alert" className="mt-1 text-sm font-medium text-danger">{upload.error}</p>}
          </div>
        </div>
        <TextField className="mt-3" label="Or paste an image link" {...field('image')} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Price (Rs)" type="number" inputMode="numeric" min="1" {...field('price')} />
        <TextField label="In stock" type="number" inputMode="numeric" min="0" {...field('countInStock')} />
        <TextField className="col-span-2" label="Old price (Rs)" optional hint="Shows the product as on offer" type="number" inputMode="numeric" min="0" {...field('originalPrice')} />
        <SelectField label="Category" options={CATEGORIES} {...field('category')} />
        <SelectField label="Type" placeholder="None" options={SUB_CATEGORIES} {...field('subCategory')} />
      </div>
      <fieldset>
        <legend className="mb-1 font-medium">Suits skin type</legend>
        <div className="flex flex-wrap gap-x-6">{['All', ...SKIN_TYPES.map((s) => s.value), 'Acne-prone'].map((t) => <label key={t} className="flex min-h-[44px] items-center gap-2.5"><input type="checkbox" className="check" checked={values.skinType.includes(t)} onChange={() => toggleSkin(t)} />{t}</label>)}</div>
        {errors.skinType && <p className="text-sm font-medium text-danger">{errors.skinType}</p>}
      </fieldset>
      <TextField label="Size" optional placeholder="50 ml" {...field('volume')} />
      <TextField label="Benefits" optional hint="Separate with commas" {...field('benefits')} />
      <TextField label="Key ingredients" optional hint="Separate with commas" {...field('ingredients')} />
      <TextArea label="How to use" optional rows={3} maxLength={1000} {...field('howToUse')} />
      <fieldset>
        <legend className="mb-1 font-medium">Show as</legend>
        {[['isFeatured', 'Featured'], ['isBestSeller', 'Best seller'], ['isNewArrival', 'New in']].map(([k, l]) => <label key={k} className="flex min-h-[44px] items-center gap-2.5"><input type="checkbox" className="check" checked={values[k]} onChange={(e) => setValue(k, e.target.checked)} />{l}</label>)}
      </fieldset>
      <div className="sticky -bottom-5 -mx-5 flex gap-3 border-t border-line bg-surface p-4">
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button type="submit" className="flex-1" loading={saving} loadingText="Saving" disabled={!dirty && !saving}>{product ? 'Save changes' : 'Add product'}</Button>
      </div>
    </form>
  );
};

const Products = ({ params, setParam }) => {
  const confirm = useConfirm();
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState(null);
  const dirty = useRef(false);
  const setDirty = useRef((v) => { dirty.current = v; }).current;
  const { data, error, reload } = useAsync(() => productService.getProducts({ limit: 100 }).then((r) => r.data), []);

  const edit = params.get('edit');
  useEffect(() => {
    if (edit && data) {
      setEditing(data.find((p) => p._id === edit) || null);
      setParam({ edit: '' });
    }
  }, [edit, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = async () => {
    if (dirty.current && !(await confirm({ title: 'Discard your changes?', body: 'What you typed has not been saved.', confirm: 'Discard changes', cancel: 'Keep editing' }))) return;
    dirty.current = false;
    setEditing(null);
  };
  const remove = async (p) => {
    if (!(await confirm({ title: `Delete ${p.title}?`, body: 'It disappears from the shop, along with its reviews. Past orders keep their record. This cannot be undone.', confirm: 'Delete product', cancel: 'Keep product' }))) return;
    try {
      await productService.deleteProduct(p._id);
      notify(`Deleted ${p.title}`);
      reload();
    } catch (e) {
      notify(e.message, { type: 'error' });
    }
  };
  const shown = data?.filter((p) => `${p.title} ${p.brand} ${p.category}`.toLowerCase().includes(term.trim().toLowerCase()));

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1"><FiSearch className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted" aria-hidden="true" /><input type="search" aria-label="Search products by name, brand or category" placeholder="Search by name, brand or category" className="control !pl-11" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
        <Button icon={FiPlus} onClick={() => setEditing('new')}>Add product</Button>
      </div>
      {error ? <LoadError error={error} onRetry={reload} /> : !data ? <Rows /> : (
        <>
          <p role="status" className="mb-2 text-sm text-muted">{plural(shown.length, 'product')}</p>
          <ul className="divide-y divide-line border-y border-line">
            {shown.map((p) => (
              <li key={p._id} className="flex items-center gap-3 py-3 sm:gap-4">
                <Thumb product={p} />
                <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[1fr_7rem_7rem] sm:items-center sm:gap-4">
                  <div className="min-w-0"><Link to={`/product/${p._id}`} className="font-medium hover:text-rose hover:underline">{p.title}</Link><p className="text-sm text-muted">{p.brand}, {p.category}</p></div>
                  <p className="font-semibold tabular-nums">{formatPrice(p.price)}</p>
                  <div><StockNote count={p.countInStock} />{p.countInStock > 5 && <p className="text-sm text-muted">{p.countInStock} left</p>}</div>
                </div>
                <div className="flex shrink-0">
                  <button type="button" aria-label={`Edit ${p.title}`} title="Edit" onClick={() => setEditing(p)} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-subtle"><FiEdit2 className="h-5 w-5" aria-hidden="true" /></button>
                  <button type="button" aria-label={`Delete ${p.title}`} title="Delete" onClick={() => remove(p)} className="grid h-11 w-11 place-items-center rounded-xl text-danger hover:bg-danger-soft"><FiTrash2 className="h-5 w-5" aria-hidden="true" /></button>
                </div>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="py-8 text-center text-muted">{data.length ? `No product matches “${term}”.` : 'No products yet. Add your first one, or run “npm run seed” in the backend folder for demo products.'}</p>}
        </>
      )}
      <EditDrawer editing={editing} onClose={close} setDirty={setDirty} onSaved={() => { dirty.current = false; setEditing(null); reload(); }} />
    </div>
  );
};

const EditDrawer = ({ editing, ...props }) => {
  // Keep the last product on screen while the drawer slides away
  const last = useRef(editing);
  if (editing) last.current = editing;
  const product = last.current === 'new' ? null : last.current;
  return (
    <Drawer open={Boolean(editing)} onClose={props.onClose} title={product ? 'Edit product' : 'Add a product'}>
      <ProductForm key={product?._id || 'new'} product={product} {...props} />
    </Drawer>
  );
};

const NEXT = { Pending: ['Processing', 'Shipped', 'Delivered', 'Cancelled'], Processing: ['Shipped', 'Delivered', 'Cancelled'], Shipped: ['Delivered', 'Cancelled'] };

const Orders = ({ params, setParam }) => {
  const confirm = useConfirm();
  const status = params.get('status') || '';
  const page = Number(params.get('page')) || 1;
  const { data, error, loading, reload } = useAsync(() => orderService.getOrders({ status: status || undefined, pageNumber: page }), [status, page]);

  const change = async (order, next) => {
    const name = `Order ${orderNumber(order._id)}`;
    const question = {
      Cancelled: { title: `Cancel ${name.toLowerCase()}?`, body: `The items go back into stock${order.isPaid && order.paymentMethod === 'Card' ? ', and the card payment is refunded' : ''}. This cannot be undone.`, confirm: 'Cancel order', cancel: 'Keep order' },
      Delivered: { title: `Mark ${name.toLowerCase()} as delivered?`, body: order.paymentMethod === 'Card' ? 'It is already paid by card. This cannot be undone.' : `This also records ${formatPrice(order.totalPrice)} in cash as paid. It cannot be undone.`, confirm: 'Mark as delivered', cancel: 'Not yet', safe: true },
    }[next];
    if (question && !(await confirm(question))) return;
    try {
      await orderService.updateOrderStatus(order._id, next);
      notify(`${name} is now ${next.toLowerCase()}`);
    } catch (e) {
      notify(e.message, { type: 'error' });
    }
    reload();
  };

  return (
    <div>
      <div role="group" aria-label="Filter by status" className="scroll-row mb-5">
        {['', ...ORDER_STATUSES].map((s) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setParam({ status: s, page: '' })} className={`min-h-[44px] shrink-0 rounded-xl border px-4 font-medium ${status === s ? 'border-ink bg-ink text-page' : 'border-field hover:border-ink'}`}>{s || 'All'}</button>)}
      </div>
      {error ? <LoadError error={error} onRetry={reload} /> : !data ? <Rows /> : !data.data.length ? <p className="py-10 text-center text-muted">{status ? `No ${status.toLowerCase()} orders.` : 'No orders yet. They appear here as soon as someone checks out.'}</p> : (
        <ul className={`divide-y divide-line border-y border-line ${loading ? 'opacity-50' : ''}`}>
          {data.data.map((o) => (
            <li key={o._id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-4 md:grid-cols-[1.4fr_7rem_7rem_11rem]">
              <div className="min-w-0"><Link to={`/order/${o._id}`} className="font-semibold hover:text-rose hover:underline">{orderNumber(o._id)}</Link><p className="truncate text-sm text-muted">{o.shippingAddress.fullName || o.user?.name || 'Deleted account'}, {o.shippingAddress.city}. {formatDate(o.createdAt)}</p></div>
              <div className="text-right md:text-left"><p className="font-semibold tabular-nums">{formatPrice(o.totalPrice)}</p><p className="text-sm text-muted">{o.card?.refundedAt ? 'Refunded' : o.paymentMethod === 'Card' ? (o.isPaid ? 'Paid by card' : 'Card') : 'Cash'}</p></div>
              <div><StatusBadge status={o.orderStatus} unpaid={awaitsPayment(o)} /></div>
              {NEXT[o.orderStatus] ? (
                <select aria-label={`Change status of order ${orderNumber(o._id)}`} className="select !min-h-[44px] !py-2" value="" onChange={(e) => change(o, e.target.value)}>
                  <option value="" disabled>Change to</option>{NEXT[o.orderStatus].filter((s) => s === 'Cancelled' || !awaitsPayment(o)).map((s) => <option key={s}>{s}</option>)}
                </select>
              ) : <p className="text-right text-sm text-muted md:text-left">Finished</p>}
            </li>
          ))}
        </ul>
      )}
      {data?.pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setParam({ page: page - 1 })}>Newer</Button>
          <p className="text-muted">Page {page} of {data.pages}</p>
          <Button size="sm" variant="secondary" disabled={page >= data.pages} onClick={() => setParam({ page: page + 1 })}>Older</Button>
        </div>
      )}
    </div>
  );
};

const Messages = () => {
  const { data, error, reload } = useAsync(() => storeService.getMessages().then((r) => r.data), []);
  const setResolved = async (m, isResolved) => {
    try {
      await storeService.setResolved(m._id, isResolved);
      notify(isResolved ? 'Marked as done' : 'Moved back to open', isResolved ? { action: 'Undo', onAction: () => setResolved(m, false), id: 'message' } : { id: 'message' });
      reload();
    } catch (e) {
      notify(e.message, { type: 'error' });
    }
  };
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Rows />;
  if (!data.length) return <p className="py-10 text-center text-muted">No messages yet. They come from the contact page.</p>;
  return (
    <ul className="space-y-4">
      {data.map((m) => (
        <li key={m._id} className={`panel p-5 ${m.isResolved ? 'bg-subtle' : ''}`}>
          <div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{m.name} <span className="font-normal text-muted">about {m.topic.toLowerCase()}{m.orderNumber && `, ${m.orderNumber}`}</span></p><p className="text-sm text-muted">{formatDateTime(m.createdAt)}</p></div>
          <p className="mt-2 whitespace-pre-wrap break-words">{m.message}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a className="inline-flex min-h-[40px] items-center rounded-xl border border-field px-3.5 text-sm font-semibold hover:border-ink" href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Your message to ${STORE.name}`)}`}>Reply to {m.email}</a>
            <Button size="sm" variant="quiet" onClick={() => setResolved(m, !m.isResolved)}>{m.isResolved ? 'Reopen' : 'Mark as done'}</Button>
          </div>
        </li>
      ))}
    </ul>
  );
};

const VIEWS = { overview: Overview, products: Products, orders: Orders, messages: Messages };

const AdminPanel = () => {
  const [params, setParams] = useSearchParams();
  const tab = VIEWS[params.get('tab')] ? params.get('tab') : 'overview';
  const View = VIEWS[tab];
  usePageTitle(`Manage store: ${tab}`);
  const setParam = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: 'edit' in changes });
  };
  return (
    <div className="wrap max-w-6xl pt-6 lg:pt-10">
      <h1 className="title">Manage store</h1>
      <nav aria-label="Store sections" className="scroll-row mb-8 mt-5 !gap-1 border-b border-line !pb-0">
        {TABS.map(([key, label]) => <Link key={key} to={`/admin?tab=${key}`} aria-current={tab === key ? 'page' : undefined} className={`-mb-px flex min-h-[48px] shrink-0 items-center border-b-[3px] px-4 font-semibold ${tab === key ? 'border-rose text-rose' : 'border-transparent text-muted hover:text-ink'}`}>{label}</Link>)}
      </nav>
      <View params={params} setParam={setParam} open={(to, extra) => setParams({ tab: to, ...extra })} />
    </div>
  );
};

export default AdminPanel;
