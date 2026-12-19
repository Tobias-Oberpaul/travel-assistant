import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installFavicon } from './favicon';
import './styles.css';

installFavicon();

// This app uses no service worker. In development, other projects on the same localhost port may
// have left one behind that serves their old app first; unregister it and reload once.
// Caches are not cleared, because they hold the downloaded Whisper model.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then(async (registrations) => {
    if (!registrations.length) return;
    await Promise.all(registrations.map((r) => r.unregister()));
    if (navigator.serviceWorker.controller) location.reload();
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
