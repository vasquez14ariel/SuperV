'use client';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

type Theme = 'dark' | 'light';
const Ctx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'dark', toggle: () => {} });
export const useTheme = () => useContext(Ctx);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');
  useEffect(() => { setTheme(document.documentElement.classList.contains('light') ? 'light' : 'dark'); }, []);
  const toggle = useCallback(() => {
    setTheme((t) => {
      const n: Theme = t === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('light', n === 'light');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', n === 'light' ? '#F1F5F9' : '#030B17');
      try { localStorage.setItem('uitscc.theme', n); } catch { /* ignore */ }
      return n;
    });
  }, []);
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}
