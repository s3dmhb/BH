import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

// Manage PWA Service Worker cleanly:
// - In dev preview, unregister stale service workers & purge old caches so edits appear immediately.
// - In production, register Network-First sw.js and trigger immediate update check.
if ('serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => {
          registration.unregister().catch(() => undefined);
        });
      })
      .catch(() => undefined);
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => {
          keys.forEach((key) => {
            if (key.startsWith('albuhasson-pwa-')) {
              caches.delete(key).catch(() => undefined);
            }
          });
        })
        .catch(() => undefined);
    }
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((registration) => {
          registration.update().catch(() => undefined);
        })
        .catch(() => {
          // Silently ignore in restricted preview/sandbox contexts
        });
    });
  }
}
