import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';

export default function ThemeToggle() {
  const root = document.documentElement;
  const [dark, setDark] = useState(() => root.dataset.theme === 'dark');
  const desired = useRef(dark);
  const active = useRef<ViewTransition | null>(null);

  function toggle() {
    const next = !desired.current;
    desired.current = next;
    const theme = next ? 'dark' : 'light';
    const apply = () => {
      if (desired.current !== next) return;
      root.dataset.theme = theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? '#161310' : '#faf7f0');
      flushSync(() => setDark(next));
      try { localStorage.setItem('civicore-theme',theme); } catch { /* The current page can still switch themes. */ }
    };

    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      apply();
      return;
    }
    if (active.current) {
      active.current.skipTransition();
      apply();
      return;
    }

    root.classList.add('theme-reveal');
    const transition = document.startViewTransition(apply);
    active.current = transition;
    void transition.finished.catch(() => {}).finally(() => {
      root.classList.remove('theme-reveal');
      active.current = null;
    });
  }

  return <button className="app-menu-button theme-button" type="button" onClick={toggle}
    aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    title={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
    {dark ? <Sun size={20} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
  </button>;
}
