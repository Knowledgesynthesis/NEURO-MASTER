import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw } from 'lucide-react';

const HOUR = 60 * 60 * 1000;

/**
 * Keeps the offline copy current. The service worker activates new builds immediately
 * (skipWaiting + clientsClaim) and checks for updates on load, on tab focus and hourly.
 * If an older page is still open when a new build activates, it shows a one-tap reload.
 */
export function UpdateBanner() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => { if (navigator.onLine) reg.update().catch(() => undefined); };
      setInterval(check, HOUR);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    },
  });
  if (!needRefresh) return null;
  return (
    <div className="mx-auto mt-3 flex max-w-6xl items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm">
      <span>A newer version is ready.</span>
      <button type="button" onClick={() => updateServiceWorker(true)} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1 font-medium text-primary-foreground">
        <RefreshCw className="h-4 w-4" /> Reload
      </button>
    </div>
  );
}
