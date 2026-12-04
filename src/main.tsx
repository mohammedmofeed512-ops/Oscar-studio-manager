import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// after an app update, old page chunks may be gone: reload once to get the new version
window.addEventListener('vite:preloadError', () => {
  if (!sessionStorage.getItem('oscar_reloaded')) { sessionStorage.setItem('oscar_reloaded', '1'); window.location.reload(); }
});
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('oscar_reloaded'), 10000));

const root = createRoot(document.getElementById('root')!);
if (import.meta.env.VITE_CLOUD) {
  // offline-first cloud version: local database in the browser + sync
  import('./local/CloudGate').then(({ default: CloudGate }) => {
    root.render(<StrictMode><CloudGate><App /></CloudGate></StrictMode>);
  });
} else {
  root.render(<StrictMode><App /></StrictMode>);
}
