import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiChevronRight, FiGrid, FiLogOut, FiPackage } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/authService';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { notify } from '../utils/notify';
import { address as addressRules, email, normalisePhone, optionalPhone, password, required } from '../utils/validators';
import Alert from '../components/UI/Alert';
import Button from '../components/UI/Button';
import { PasswordField, TextField } from '../components/UI/Field';
import AddressFields from '../components/Cart/AddressFields';
import { PasswordRule } from './SignUp';

// Each section saves on its own. The button wakes up only when there is something to save.
const Section = ({ title, children, form, onSubmit, dirty, saveLabel }) => (
  <section className="panel p-5 sm:p-6">
    <h2 className="mb-5 font-display text-2xl font-bold">{title}</h2>
    <form ref={form.formRef} onSubmit={onSubmit} noValidate>
      {form.formError && <Alert className="mb-5" title="Not saved">{form.formError}</Alert>}
      {children}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!dirty && !form.saving} loading={form.saving} loadingText="Saving">{saveLabel}</Button>
        {dirty && !form.saving && <p className="text-sm text-muted">You have unsaved changes.</p>}
      </div>
    </form>
  </section>
);

const changed = (a, b) => Object.keys(a).some((k) => (a[k] || '') !== (b[k] || ''));
const pick = (from = {}) => Object.fromEntries(Object.keys(addressRules).map((k) => [k, from[k] || '']));

const Profile = () => {
  usePageTitle('My details');
  const { user, updateProfile, logout, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [savedDetails, setSavedDetails] = useState({ name: user.name, email: user.email, phone: user.phone || '' });
  const [savedAddress, setSavedAddress] = useState(pick(user.address));
  const details = useForm(savedDetails, { name: required('your name'), email, phone: optionalPhone });
  const address = useForm(savedAddress, addressRules);
  const pass = useForm({ currentPassword: '', newPassword: '' }, { currentPassword: (v) => (v || user.usesGoogle ? '' : 'Enter your current password'), newPassword: password });

  const dirty = { details: changed(details.values, savedDetails), address: changed(address.values, savedAddress), pass: Boolean(pass.values.currentPassword || pass.values.newPassword) };
  const unsaved = Object.values(dirty).some(Boolean);

  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const saveDetails = details.submit(async (v) => {
    const next = { ...v, phone: v.phone ? normalisePhone(v.phone) : '' };
    await updateProfile(next);
    details.setValues(next);
    setSavedDetails(next);
    notify('Details saved');
  });
  const saveAddress = address.submit(async (v) => {
    const next = { ...v, phone: normalisePhone(v.phone) };
    await updateProfile({ address: { ...next, country: 'Pakistan' } });
    address.setValues(next);
    setSavedAddress(next);
    notify('Address saved. Checkout will fill it in for you.');
  });
  const savePassword = pass.submit(async (v) => {
    await authService.changePassword(v);
    pass.setValues({ currentPassword: '', newPassword: '' });
    notify('Password changed');
  });

  const row = 'flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-subtle';
  return (
    <div className="wrap max-w-5xl pt-6 lg:pt-10">
      <h1 className="title">My details</h1>
      <p className="mt-1 text-muted">Signed in as {user.email}</p>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[15rem_1fr] lg:gap-10">
        <nav aria-label="Account" className="panel p-2 lg:sticky lg:top-24">
          <Link to="/orders" className={row}><FiPackage aria-hidden="true" /> My orders <FiChevronRight className="ml-auto text-muted" aria-hidden="true" /></Link>
          {isAdmin && <Link to="/admin" className={row}><FiGrid aria-hidden="true" /> Manage store <FiChevronRight className="ml-auto text-muted" aria-hidden="true" /></Link>}
          <button type="button" className={row} onClick={() => { logout(); navigate('/'); }}><FiLogOut aria-hidden="true" /> Sign out</button>
        </nav>
        <div className="space-y-6">
          <Section title="About you" form={details} onSubmit={saveDetails} dirty={dirty.details} saveLabel="Save details">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField label="Full name" autoComplete="name" maxLength={50} {...details.field('name')} />
              <TextField label="Mobile number" optional type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" {...details.field('phone')} />
              <TextField className="sm:col-span-2" label="Email" hint="You sign in with this" type="email" autoComplete="email" {...details.field('email')} />
            </div>
          </Section>
          <Section title="Delivery address" form={address} onSubmit={saveAddress} dirty={dirty.address} saveLabel="Save address"><AddressFields field={address.field} /></Section>
          <Section title="Password" form={pass} onSubmit={savePassword} dirty={dirty.pass} saveLabel="Change password">
            <div className="grid gap-5 sm:grid-cols-2">
              <PasswordField label="Current password" hint={user.usesGoogle ? 'Leave empty if you have only used Google to sign in' : undefined} autoComplete="current-password" {...pass.field('currentPassword')} />
              <div className="space-y-2">
                <PasswordField label="New password" autoComplete="new-password" {...pass.field('newPassword')} />
                <PasswordRule value={pass.values.newPassword} />
              </div>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
};

export default Profile;
