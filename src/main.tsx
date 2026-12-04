import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const root = createRoot(document.getElementById('root')!);
if (import.meta.env.VITE_CLOUD) {
  // offline-first cloud version: local database in the browser + sync
  import('./local/CloudGate').then(({ default: CloudGate }) => {
    root.render(<StrictMode><CloudGate><App /></CloudGate></StrictMode>);
  });
} else {
  root.render(<StrictMode><App /></StrictMode>);
}
