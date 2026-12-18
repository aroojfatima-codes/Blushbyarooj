import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authService } from '../services/authService';
import { getGoogleToken } from '../firebase';
import { readStore, writeStore } from '../utils/helpers';
import { notify } from '../utils/notify';

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  // Read straight away, so signed-in pages never flash the sign-in screen
  const [user, setUser] = useState(() => readStore('user', null));

  const save = useCallback((data) => {
    if (data) writeStore('user', data);
    else localStorage.removeItem('user');
    setUser(data);
  }, []);

  useEffect(() => {
    const expired = () => {
      save(null);
      notify('You were signed out because your session ended. Sign in to continue.', { type: 'error', id: 'session' });
    };
    const otherTab = (e) => e.key === 'user' && setUser(readStore('user', null));
    window.addEventListener('session-expired', expired);
    window.addEventListener('storage', otherTab);
    return () => {
      window.removeEventListener('session-expired', expired);
      window.removeEventListener('storage', otherTab);
    };
  }, [save]);

  // These throw when they fail, so each form can show the reason next to the field
  const value = useMemo(() => {
    const signInWith = async (request, greeting) => {
      const { data } = await request;
      save(data);
      notify(greeting(data.name.split(' ')[0]));
      return data;
    };
    return {
      user,
      isAdmin: Boolean(user?.isAdmin),
      register: (details) => signInWith(authService.register(details), (n) => `Welcome, ${n}. Your account is ready.`),
      login: (details) => signInWith(authService.login(details), (n) => `Signed in. Welcome back, ${n}.`),
      resetPassword: (token, password) =>
        signInWith(authService.resetPassword(token, password), () => 'Password changed. You are signed in.'),
      googleLogin: async () => {
        let token;
        try {
          token = await getGoogleToken();
        } catch (error) {
          if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request') return null;
          throw new Error(
            error.code === 'auth/popup-blocked'
              ? 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.'
              : 'Google sign-in did not finish. Try again, or use your email and password.'
          );
        }
        return signInWith(authService.googleLogin(token), (n) => `Signed in. Welcome, ${n}.`);
      },
      updateProfile: async (changes) => {
        const { data } = await authService.updateProfile(changes);
        save(data);
        return data;
      },
      logout: () => {
        save(null);
        notify('Signed out. Your cart is still saved on this device.');
      },
    };
  }, [user, save]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
