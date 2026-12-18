import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { authService } from '../services/authService';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { email } from '../utils/validators';
import AuthPage from '../components/Layout/AuthPage';
import Alert from '../components/UI/Alert';
import Button from '../components/UI/Button';
import { TextField } from '../components/UI/Field';

const ForgotPassword = () => {
  usePageTitle('Reset your password');
  const { state } = useLocation();
  const [sent, setSent] = useState(null);
  const { field, submit, saving, formError, formRef, values } = useForm({ email: state?.email || '' }, { email });

  return (
    <AuthPage title="Reset your password" intro={!sent && 'Enter your email and we will send you a link to choose a new password.'}>
      {sent ? (
        <>
          {sent.emailIsConfigured ? (
            <Alert tone="success" title="Check your email">If {values.email} has an account, a reset link is on its way. It works for 30 minutes. Look in spam if you do not see it.</Alert>
          ) : (
            <Alert tone="warning" title="This store cannot send email yet">If {values.email} has an account, the store owner can find the reset link in the backend terminal. Email starts working once SMTP is set in backend/.env.</Alert>
          )}
          <Button className="mt-5" variant="secondary" onClick={() => setSent(null)}>Use a different email</Button>
        </>
      ) : (
        <form ref={formRef} onSubmit={submit(async (v) => setSent((await authService.forgotPassword(v.email)).data))} noValidate className="space-y-5">
          {formError && <Alert title="The link was not sent">{formError}</Alert>}
          <TextField label="Email" type="email" inputMode="email" autoComplete="email" {...field('email')} />
          <Button full size="lg" type="submit" loading={saving} loadingText="Sending">Send reset link</Button>
        </form>
      )}
      <p className="mt-6"><Link to="/signin" className="link">Back to sign in</Link></p>
    </AuthPage>
  );
};

export default ForgotPassword;
