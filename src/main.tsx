import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from './observabilidade/ErrorBoundary';
import { iniciarSentry } from './observabilidade/sentry';

// Sentry é opcional: só liga se existir VITE_SENTRY_DSN
iniciarSentry(import.meta.env);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);

// Registra o service worker (necessário para instalar o app e receber avisos push)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
