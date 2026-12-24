import { sentryEnabled } from './sentry';
import { reactErrorHandler } from '@sentry/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { createCaughtErrorHandler } from './utils/createCaughtErrorHandler';
import i18n from './i18n/i18n';
import { LOG_ERROR_PREFIX, logError, toast } from '@flaner/shared/utils';
import { z } from 'zod';

// Zod's JIT probes `new Function("")`, which the CSP reports as an unsafe-eval violation on every load. The config sits
// on globalThis, so it also covers the remotes' own Zod copies.
z.config({ jitless: true });

const toError = (value: Error | string) => (value instanceof Error ? value : new Error(String(value)));

// Errors outside React Query (and best-effort failures passed to reportError) end up here.
// preventDefault: logError already prints the error (once), so the browser's own "Uncaught" line is dropped.
window.addEventListener('error', (event) => {
  event.preventDefault();
  logError('global', toError(event.error ?? event.message));
});
window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  logError('global', toError(event.reason));
});

// Service Worker management:
// - In development: unregister any previously registered SW to prevent stale cache interference
// - In production: register the SW for offline support and caching
if ('serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    // Forcefully unregister any lingering service workers in dev mode
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
        console.log('[SW] Unregistered stale service worker in dev mode');
      }
    });
  } else {
    // Production: dynamically import the PWA register module
    // A failed import / update rejects unhandled, so the window listener above reports it
    import('virtual:pwa-register').then(({ registerSW }) => {
      const updateSW = registerSW({
        immediate: true,
        // registerSW swallows registration failures: report them here
        onRegisterError: (error: Error) => logError('global', error),
        // Ask instead of reloading: a forced reload mid-use loses unsaved forms.
        onNeedRefresh() {
          toast.message(i18n.t('pwa.updateAvailable'), {
            duration: Infinity,
            action: { label: i18n.t('pwa.refresh'), onClick: () => void updateSW(true) },
          });
        },
      });
    });
  }
}

const container = document.getElementById('root');
if (!container) throw new Error('#root element not found');

// With Sentry on, React's root errors go to it (with the component stack) and still to the console
const reportReactError = reactErrorHandler((error) => console.error(LOG_ERROR_PREFIX, error));
const rootOptions = sentryEnabled
  ? { onUncaughtError: reportReactError, onCaughtError: createCaughtErrorHandler(reportReactError), onRecoverableError: reportReactError }
  : {};

createRoot(container, rootOptions).render(
  <StrictMode>
    <App />
  </StrictMode>
);
