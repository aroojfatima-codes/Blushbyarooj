import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { readStore, writeStore } from '../utils/helpers';

const SettingsContext = createContext();
export const useSettings = () => useContext(SettingsContext);

export const SettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState(() => ({
    theme: 'system', textSize: 'standard', ...readStore('settings', {}),
  }));

  useEffect(() => {
    writeStore('settings', settings);
    const system = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = settings.theme === 'dark' || (settings.theme === 'system' && system.matches);
      const root = document.documentElement;
      root.classList.toggle('dark', dark);
      root.style.fontSize = settings.textSize === 'large' ? '112.5%' : '';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#170B12' : '#FFFFFF');
    };
    apply();
    system.addEventListener('change', apply);
    return () => system.removeEventListener('change', apply);
  }, [settings]);

  const value = useMemo(
    () => ({ ...settings, change: (next) => setSettings((s) => ({ ...s, ...next })) }),
    [settings]
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};
