import React from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FiCheck } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { email, password, required } from '../utils/validators';
import AuthPage, { GoogleButton } from '../components/Layout/AuthPage';
import Alert from '../components/UI/Alert';
import Button from '../components/UI/Button';
import { PasswordField, TextField } from '../components/UI/Field';

// Ticks off the rule as you type, before you press the button
export const PasswordRule = ({ value }) => {
  const ok = value.length >= 8;
  return (
    <p className={`flex items-center gap-2 text-sm ${ok ? 'font-medium text-pista-ink' : 'text-muted'}`}>
      <span className={`grid h-5 w-5 place-items-center rounded-full ${ok ? 'bg-pista' : 'border border-field'}`}>{ok && <FiCheck className="h-3.5 w-3.5" aria-hidden="true" />}</span>
      At least 8 characters{ok ? '' : value ? ` (${8 - value.length} to go)` : ''}
    </p>
  );
};

const SignUp = () => {
  usePageTitle('Create an account');
  const { user, register } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const from = state?.from || '/products';
  const { field, submit, saving, formError, formRef, values } = useForm({ name: '', email: '', password: '' }, { name: required('your name'), email, password });

  if (user && !saving) return <Navigate to={from} replace />;

  return (
    <AuthPage title="Create an account" intro="It takes a minute. You need one to place and track orders.">
      <GoogleButton onDone={() => navigate(from, { replace: true })} />
      <form ref={formRef} onSubmit={submit(register)} noValidate className="space-y-5">
        {formError && <Alert title="Your account was not created">{formError}</Alert>}
        <TextField label="Full name" autoComplete="name" maxLength={50} {...field('name')} />
        <TextField label="Email" hint="For order updates and resetting your password" type="email" inputMode="email" autoComplete="email" {...field('email')} />
        <div className="space-y-2">
          <PasswordField label="Password" autoComplete="new-password" {...field('password')} />
          <PasswordRule value={values.password} />
        </div>
        <Button full size="lg" type="submit" loading={saving} loadingText="Creating your account">Create account</Button>
      </form>
      <p className="mt-6 text-center">Already have an account? <Link to="/signin" state={{ ...state, email: values.email }} className="link">Sign in</Link></p>
    </AuthPage>
  );
};

export default SignUp;
