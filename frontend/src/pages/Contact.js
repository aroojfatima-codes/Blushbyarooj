import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiClock, FiMail, FiMapPin, FiPhone } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { storeService } from '../services/storeService';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { STORE } from '../utils/constants';
import { email, required } from '../utils/validators';
import Alert from '../components/UI/Alert';
import Button from '../components/UI/Button';
import { SelectField, TextArea, TextField } from '../components/UI/Field';

const TOPICS = ['An order', 'A product', 'Returns', 'Something else'];
const MAX = 2000;

const Contact = () => {
  usePageTitle('Contact us');
  const { user } = useAuth();
  const [params] = useSearchParams();
  const order = params.get('order') || '';
  const [sent, setSent] = useState(false);
  const { field, submit, saving, formError, formRef, values, setValue } = useForm(
    { name: user?.name || '', email: user?.email || '', topic: order ? 'An order' : '', orderNumber: order, message: '' },
    { name: required('your name'), email, topic: (v) => (v ? '' : 'Choose what this is about'), orderNumber: () => '', message: required('your message') }
  );
  const send = submit(async (v) => {
    await storeService.sendMessage(v);
    setSent(true);
    setValue('message', '');
  });
  const aboutOrder = ['An order', 'Returns'].includes(values.topic);

  return (
    <div className="wrap max-w-6xl pt-6 lg:pt-10">
      <h1 className="title">Contact us</h1>
      <p className="mt-1 text-lg text-muted">Many answers are already in <Link to="/help" className="link">Help</Link>. For anything else, write to us.</p>
      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_20rem] lg:gap-16">
        {sent ? (
          <Alert tone="success" title="Message sent" action={<Button size="sm" variant="secondary" onClick={() => setSent(false)}>Write another message</Button>}>We will reply to {values.email}.</Alert>
        ) : (
          <form ref={formRef} onSubmit={send} noValidate className="space-y-5">
            {formError && <Alert title="Your message was not sent">{formError} What you wrote is still here.</Alert>}
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Your name" autoComplete="name" {...field('name')} />
              <TextField label="Email" type="email" inputMode="email" autoComplete="email" {...field('email')} />
              <SelectField label="What is this about?" placeholder="Choose one" options={TOPICS} {...field('topic')} />
              {aboutOrder && <TextField label="Order number" optional maxLength={40} {...field('orderNumber')} />}
            </div>
            <div>
              <TextArea label="Message" rows={6} maxLength={MAX} {...field('message')} />
              {values.message.length > MAX - 300 && <p className="mt-1 text-right text-sm text-muted">{MAX - values.message.length} characters left</p>}
            </div>
            <Button type="submit" size="lg" loading={saving} loadingText="Sending">Send message</Button>
          </form>
        )}
        <address className="space-y-5 rounded-3xl bg-subtle p-6 not-italic">
          {[[FiPhone, 'Call', <a className="link" href={`tel:${STORE.phone.replace(/\s/g, '')}`}>{STORE.phone}</a>], [FiMail, 'Email', <a className="link break-all" href={`mailto:${STORE.email}`}>{STORE.email}</a>], [FiMapPin, 'Visit', STORE.address], [FiClock, 'Open', STORE.hours]].map(([Icon, label, value]) => (
            <div key={label} className="flex gap-4"><Icon className="mt-1 h-5 w-5 shrink-0 text-rose" aria-hidden="true" /><div><p className="font-semibold">{label}</p><p>{value}</p></div></div>
          ))}
        </address>
      </div>
    </div>
  );
};

export default Contact;
