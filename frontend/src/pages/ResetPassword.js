import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useForm } from '../hooks/useForm';
import { usePageTitle } from '../hooks/usePageTitle';
import { password } from '../utils/validators';
import AuthPage from '../components/Layout/AuthPage';
import Alert from '../components/UI/Alert';
import Button from '../components/UI/Button';
import { PasswordField } from '../components/UI/Field';
import { PasswordRule } from './SignUp';

const ResetPassword = () => {
  usePageTitle('Choose a new password');
  const { token } = useParams();
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const { field, submit, saving, formError, formRef, values } = useForm({ password: '' }, { password });
  const save = submit(async (v) => {
    await resetPassword(token, v.password);
    navigate('/products', { replace: true });
  });
  return (
    <AuthPage title="Choose a new password">
      <form ref={formRef} onSubmit={save} noValidate className="space-y-5">
        {formError && <Alert title="Your password was not changed" action={<Link to="/forgot-password" className="link">Get a new link</Link>}>{formError}</Alert>}
        <div className="space-y-2">
          <PasswordField label="New password" autoComplete="new-password" {...field('password')} />
          <PasswordRule value={values.password} />
        </div>
        <Button full size="lg" type="submit" loading={saving} loadingText="Saving">Save password and sign in</Button>
      </form>
    </AuthPage>
  );
};

export default ResetPassword;
