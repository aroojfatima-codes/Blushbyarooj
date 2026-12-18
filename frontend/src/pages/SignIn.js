import React from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { email } from '../utils/validators';
import AuthPage, { GoogleButton } from '../components/Layout/AuthPage';
import Alert from '../components/UI/Alert';
import Button from '../components/UI/Button';
import { PasswordField, TextField } from '../components/UI/Field';

const SignIn = () => {
  usePageTitle('Sign in');
  const { user, login } = useAuth();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { field, submit, saving, formError, formRef, values } = useForm({ email: state?.email || '', password: '' }, { email, password: (v) => (v ? '' : 'Enter your password') });
  const from = state?.from || '/products';

  if (user && !saving) return <Navigate to={from} replace />;

  return (
    <AuthPage title="Sign in" intro={state?.reason || 'Track orders, save your address and check out faster.'}>
      <GoogleButton onDone={() => navigate(from, { replace: true })} />
      <form ref={formRef} onSubmit={submit(login)} noValidate className="space-y-5">
        {formError && <Alert title="You are not signed in">{formError}</Alert>}
        <TextField label="Email" type="email" inputMode="email" autoComplete="email" {...field('email')} />
        <div>
          <PasswordField label="Password" autoComplete="current-password" {...field('password')} />
          <Link to="/forgot-password" state={{ email: values.email }} className="link mt-1 inline-flex min-h-[44px] items-center text-sm">Forgot your password?</Link>
        </div>
        <Button full size="lg" type="submit" loading={saving} loadingText="Signing in">Sign in</Button>
      </form>
      <p className="mt-6 text-center">New here? <Link to="/signup" state={state} className="link">Create an account</Link></p>
    </AuthPage>
  );
};

export default SignIn;
