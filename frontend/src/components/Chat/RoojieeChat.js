import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FiArrowUp, FiPackage, FiRotateCcw, FiX } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { aiService } from '../../services/aiService';
import { formatDate, formatPrice, orderNumber, readStore, writeStore } from '../../utils/helpers';
import Button from '../UI/Button';
import ProductImage, { tintFor } from '../UI/ProductImage';

const BARS = ['bg-step-1', 'bg-step-2', 'bg-step-3', 'bg-step-4', 'bg-step-5'];
const STATUS = { Pending: 'Order received', Processing: 'Being packed', Shipped: 'On its way', Delivered: 'Delivered', Cancelled: 'Cancelled' };

// Roojiee's face is the shop's staircase. While it thinks, the steps climb.
const Face = ({ busy, className = 'h-10 w-10' }) => (
  <span aria-hidden="true" className={`flex shrink-0 items-end justify-center gap-[2px] overflow-hidden rounded-full bg-rose-soft px-2 pb-2 ${className}`}>
    {BARS.map((c, i) => (
      <span key={c} className={`w-1 origin-bottom rounded-t-sm ${c} ${busy ? 'animate-climb' : ''}`} style={{ height: `${26 + i * 16}%`, animationDelay: `${i * 120}ms` }} />
    ))}
  </span>
);

const Products = ({ items, onPick }) => (
  <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" aria-label="Products">
    {items.map((p) => (
      <li key={p._id} className="w-36 shrink-0">
        <Link to={`/product/${p._id}`} onClick={onPick} className="group block">
          <span className={`block aspect-[5/6] overflow-hidden rounded-2xl ${tintFor(p)}`}><ProductImage src={p.image} className="h-full w-full" /></span>
          <span className="mt-2 line-clamp-2 block text-sm font-medium leading-snug group-hover:underline">{p.title}</span>
          <span className="block text-sm font-semibold tabular-nums">{p.countInStock > 0 ? formatPrice(p.price) : 'Sold out'}</span>
        </Link>
      </li>
    ))}
  </ul>
);

const Orders = ({ items, onPick }) => (
  <ul className="space-y-2" aria-label="Orders">
    {items.filter((o) => o.orderItems).map((o) => (
      <li key={o._id}>
        <Link to={`/order/${o._id}`} onClick={onPick} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 hover:border-ink">
          <FiPackage className="h-5 w-5 shrink-0 text-rose" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-semibold">{STATUS[o.orderStatus] || o.orderStatus}</span>
            <span className="block text-muted">{orderNumber(o._id)}, {formatDate(o.createdAt)}</span>
          </span>
          <span className="text-sm font-semibold tabular-nums">{formatPrice(o.totalPrice)}</span>
        </Link>
      </li>
    ))}
  </ul>
);

const RoojieeChat = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const id = useRef(null);
  const asked = useRef(0);
  const input = useRef(null);
  const opener = useRef(null);
  const end = useRef(null);
  const panel = useRef(null);
  const key = `roojieeChat:${user?._id || 'guest'}`;

  // Each person has their own chat. Signing in or out switches to theirs.
  useEffect(() => {
    asked.current += 1;
    id.current = readStore(key, null, window.sessionStorage);
    setMessages([]);
    setBusy(false);
  }, [key]);

  useEffect(() => {
    if (!open || messages.length || !id.current) return;
    const turn = asked.current;
    aiService.history(id.current)
      .then(({ messages: old }) => turn === asked.current && setMessages(old.map((m) => ({ from: m.role === 'user' ? 'me' : 'ai', text: m.text }))))
      .catch(() => { id.current = null; });
  }, [open, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) input.current?.focus();
    else if (wasOpen.current) opener.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy, open]);

  // The input grows with the text, up to about 5 lines, and never scrolls sideways
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [text, open]);

  // Keep the chat above the phone keyboard, using the real visible height
  useEffect(() => {
    if (!open || !window.visualViewport) return undefined;
    const viewport = window.visualViewport;
    const fit = () => {
      const el = panel.current;
      if (!el) return;
      if (window.innerWidth >= 640) {
        el.style.height = '';
        el.style.top = '';
        el.style.bottom = '';
        return;
      }
      el.style.height = `${viewport.height}px`;
      el.style.top = `${viewport.offsetTop}px`;
      el.style.bottom = 'auto';
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    window.addEventListener('resize', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, [open]);

  const close = () => setOpen(false);
  // On a phone the chat covers the page, so following a link closes it
  const leave = () => { if (window.innerWidth < 640) setOpen(false); };

  // Escape closes the chat, and Tab stays inside it while it is open
  const onPanelKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const nodes = panel.current?.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    const list = [...(nodes || [])].filter((n) => n.offsetParent !== null);
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  const add = (m) => setMessages((all) => [...all, m]);

  const send = async (words) => {
    const message = words.trim();
    if (!message || busy) return;
    const turn = asked.current;
    setText('');
    add({ from: 'me', text: message });
    setBusy(true);
    try {
      let r;
      try {
        r = await aiService.send(message, id.current || undefined);
      } catch (error) {
        if (error.status !== 404 || !id.current) throw error;
        id.current = null; // the old chat has been deleted, so start a new one
        r = await aiService.send(message);
      }
      if (turn !== asked.current) return;
      id.current = r.conversationId;
      writeStore(key, r.conversationId, window.sessionStorage);
      add({ from: 'ai', text: r.reply, results: r.results, pending: r.pending });
    } catch (error) {
      if (turn === asked.current) add({ from: 'ai', text: error.message, retry: message });
    } finally {
      if (turn === asked.current) setBusy(false);
    }
  };

  const answer = async (index, pending, yes) => {
    const mark = (state) => setMessages((all) => all.map((m, i) => (i === index ? { ...m, answered: state } : m)));
    mark('busy');
    try {
      await (yes ? aiService.confirm(pending.id) : aiService.decline(pending.id));
      mark(yes ? 'done' : 'kept');
    } catch (error) {
      mark('failed');
      add({ from: 'ai', text: error.status === 404 ? 'That request has expired. Ask me again and I will prepare it again.' : error.message });
    }
  };

  const restart = () => {
    if (id.current) aiService.forget(id.current).catch(() => {});
    asked.current += 1;
    id.current = null;
    window.sessionStorage.removeItem(key);
    setMessages([]);
    setBusy(false);
    input.current?.focus();
  };

  if (pathname === '/checkout' || pathname === '/admin') return null;
  const ideas = [user ? 'Where is my order?' : 'How much is delivery?', 'Build a routine for oily skin', 'A gentle toner under Rs 1,000', 'Mujhe dry skin ke liye cream chahiye'];

  return (
    <>
      <button
        ref={opener}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Ask Roojiee AI"
        className={`fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] right-3 z-30 inline-flex items-center gap-2 rounded-full border border-line bg-surface/95 p-1.5 font-semibold shadow-[0_8px_30px_rgb(42_16_32/0.22)] backdrop-blur transition hover:-translate-y-0.5 active:scale-95 md:bottom-6 md:right-6 md:pr-5 ${open ? 'invisible' : ''}`}
      >
        <Face className="h-11 w-11" /><span className="hidden md:inline">Ask Roojiee AI</span>
      </button>

      {open && (
        <section
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label="Chat with Roojiee AI"
          onKeyDown={onPanelKey}
          className="fixed inset-0 z-40 flex animate-fade-in flex-col bg-page sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(42rem,calc(100dvh-3rem))] sm:w-[25rem] sm:overflow-hidden sm:rounded-[2rem] sm:border sm:border-line sm:shadow-2xl"
        >
          <div className="flex items-center gap-3 bg-rose-soft px-4 py-3">
            <Face busy={busy} className="h-11 w-11 !bg-surface" />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-bold leading-tight">Roojiee AI</h2>
              <p className="text-sm text-muted">Your skincare helper</p>
            </div>
            {messages.length > 0 && <button type="button" onClick={restart} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface" aria-label="Start again and delete this chat"><FiRotateCcw className="h-5 w-5" aria-hidden="true" /></button>}
            <button type="button" onClick={close} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface" aria-label="Close chat"><FiX className="h-6 w-6" aria-hidden="true" /></button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5" role="log" aria-live="polite" tabIndex={0} aria-label="Messages">
            {messages.length === 0 && !busy && (
              <div>
                <p className="font-display text-2xl font-bold leading-tight">Hi{user ? ` ${user.name.split(' ')[0]}` : ''}, I'm Roojiee. What does your skin need today?</p>
                <p className="mt-2 text-muted">Ask in English, Urdu or Roman Urdu.</p>
                <ul className="mt-5 space-y-2">
                  {ideas.map((i) => <li key={i}><button type="button" onClick={() => send(i)} className="min-h-[44px] rounded-full border border-field px-4 py-2 text-left font-medium hover:border-ink hover:bg-subtle">{i}</button></li>)}
                </ul>
              </div>
            )}
            <div className="space-y-4">
              {messages.map((m, i) => {
                const of = (entity) => m.results?.find((r) => r.entity === entity)?.items || [];
                return (
                  <div key={i} className={m.from === 'me' ? 'flex justify-end' : 'space-y-3'}>
                    <p dir="auto" className={`w-fit max-w-[88%] whitespace-pre-line break-words rounded-3xl px-4 py-2.5 leading-relaxed ${m.from === 'me' ? 'rounded-br-lg bg-rose text-rose-on' : 'rounded-bl-lg bg-subtle'}`}>
                      <span className="sr-only">{m.from === 'me' ? 'You: ' : 'Roojiee: '}</span>{m.text}
                    </p>
                    {of('product').length > 0 && <Products items={of('product')} onPick={leave} />}
                    {of('order').length > 0 && <Orders items={of('order')} onPick={leave} />}
                    {m.retry && <Button size="sm" variant="secondary" className="min-h-[44px]" onClick={() => send(m.retry)}>Try again</Button>}
                    {m.pending && (
                      <div className="rounded-3xl border-2 border-rose p-4">
                        <p className="font-semibold">{m.pending.summary}</p>
                        {m.answered === 'done' && <p className="mt-1 text-pista-ink" role="status">Done.</p>}
                        {m.answered === 'kept' && <p className="mt-1 text-muted" role="status">Nothing was changed.</p>}
                        {(!m.answered || m.answered === 'busy') && (
                          <div className="mt-3 flex gap-2">
                            <Button size="sm" className="min-h-[44px]" loading={m.answered === 'busy'} onClick={() => answer(i, m.pending, true)}>Confirm</Button>
                            <Button size="sm" variant="secondary" className="min-h-[44px]" disabled={m.answered === 'busy'} onClick={() => answer(i, m.pending, false)}>Keep as it is</Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {busy && <p className="flex items-center gap-2 text-muted" role="status"><Face busy className="h-8 w-8 !px-1.5 !pb-1.5" /> Looking for you</p>}
            </div>
            <div ref={end} />
          </div>

          <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="border-t border-line px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={input}
                rows={1}
                value={text}
                dir="auto"
                maxLength={2000}
                aria-label="Your message"
                placeholder="Ask about skin, products or orders"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }}
                className="control max-h-32 min-h-[48px] min-w-0 flex-1 resize-none overflow-y-auto !rounded-3xl !px-4 !py-3"
              />
              <button type="submit" disabled={!text.trim() || busy} aria-label="Send" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-rose text-rose-on transition duration-150 hover:bg-rose-strong active:scale-95 disabled:opacity-50"><FiArrowUp className="h-6 w-6" aria-hidden="true" /></button>
            </div>
            {2000 - text.length <= 300 && (
              <p className="mt-1 text-right text-xs text-muted" aria-live="polite">{2000 - text.length} characters left</p>
            )}
            <p className="mt-2 text-xs text-muted">AI can make mistakes. Please don't share card numbers or passwords.</p>
          </form>
        </section>
      )}
    </>
  );
};

export default RoojieeChat;
