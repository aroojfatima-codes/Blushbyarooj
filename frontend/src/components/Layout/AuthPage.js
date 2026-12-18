import React from 'react';
import { googleIsConfigured } from '../../firebase';
import { useAuth } from '../../context/AuthContext';
import { FcGoogle } from 'react-icons/fc';
import { STEPS } from '../../utils/routine';
import Alert from '../UI/Alert';
import Button from '../UI/Button';

const AuthPage = ({ title, intro, children }) => (
  <div className="wrap grid max-w-6xl items-center gap-12 pt-8 sm:pt-14 lg:grid-cols-2">
    <div className="mx-auto w-full max-w-md">
      <h1 className="title">{title}</h1>
      {intro && <p className="mt-2 text-muted">{intro}</p>}
      <div className="mt-6">{children}</div>
    </div>
    <div aria-hidden="true" className="hidden h-[30rem] items-end overflow-hidden rounded-3xl bg-rose-soft lg:flex">
      {STEPS.map((s, i) => (
        <div key={s.key} className="min-w-0 flex-1"><img src={s.image} alt="" className="mx-auto -mb-[8%] w-[92%]" /><div className={s.block} style={{ height: `${3 + i * 3.4}rem` }} /></div>
      ))}
    </div>
  </div>
);

// Only appears once Firebase keys are set, so nobody presses a button that cannot work
export const GoogleButton = ({ onDone }) => {
  const { googleLogin } = useAuth();
  const [state, setState] = React.useState({ busy: false, error: '' });
  if (!googleIsConfigured) return null;

  const run = async () => {
    setState({ busy: true, error: '' });
    try {
      const user = await googleLogin();
      setState({ busy: false, error: '' });
      if (user) onDone(user);
    } catch (e) {
      setState({ busy: false, error: e.message });
    }
  };
  return (
    <div className="mb-6">
      {state.error && <Alert className="mb-4" title="Google sign-in did not work">{state.error}</Alert>}
      <Button full variant="secondary" loading={state.busy} loadingText="Waiting for Google" icon={FcGoogle} onClick={run}>Continue with Google</Button>
      <p className="mt-6 flex items-center gap-4 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or use your email</p>
    </div>
  );
};

export default AuthPage;
