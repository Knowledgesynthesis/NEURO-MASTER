import { useEffect, type ReactNode } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { BookOpen, Brain, Calculator, Home, Layers, Stethoscope, Moon, Sun } from 'lucide-react';
import { useProgress } from '@/store/progress';
import { cn } from '@/lib/utils';
import { UpdateBanner } from './UpdateBanner';

const DESKTOP = [
  { to: '/learn', label: 'Learn' },
  { to: '/cases', label: 'Cases' },
  { to: '/practice', label: 'Practice' },
  { to: '/flashcards', label: 'Flashcards' },
  { to: '/formulas', label: 'Formulas' },
  { to: '/sources', label: 'Sources' },
];

const MOBILE = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/learn', label: 'Learn', icon: BookOpen },
  { to: '/cases', label: 'Cases', icon: Stethoscope },
  { to: '/practice', label: 'Practice', icon: Brain },
  { to: '/flashcards', label: 'Cards', icon: Layers },
  { to: '/formulas', label: 'Formulas', icon: Calculator },
];

export function Shell({ children }: { children: ReactNode }) {
  const dark = useProgress((s) => s.dark);
  const toggle = useProgress((s) => s.toggleDark);
  const { pathname } = useLocation();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="min-h-screen pb-20 lg:pb-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-background focus:p-2">Skip to content</a>
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link to="/" className="flex shrink-0 items-center gap-2 font-bold">
            <img src="/icon.svg" alt="" className="h-7 w-7" />
            <span>Neuro Master</span>
          </Link>
          <nav className="ml-2 hidden gap-0.5 lg:flex" aria-label="Main">
            {DESKTOP.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cn('whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium transition', isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <button type="button" onClick={toggle} className="ml-auto rounded-lg p-2 hover:bg-muted" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
            {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </header>
      <UpdateBanner />
      <main id="main" className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-8 pt-4 text-xs text-muted-foreground">
        Checked against primary sources in December 2026. Confirm doses against your local protocol.
      </footer>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t bg-background/95 backdrop-blur lg:hidden" aria-label="Main">
        {MOBILE.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium', isActive ? 'text-primary' : 'text-muted-foreground')}>
            <n.icon className="h-5 w-5" />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
