import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Apply saved theme immediately before first paint to avoid a light flash.
try {
  const savedTheme = window.localStorage.getItem('rolescout:theme');
  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch {
  // Ignore storage restrictions.
}

if (
  document.body.dataset.context === 'webapp' &&
  'serviceWorker' in navigator &&
  window.location.protocol === 'https:'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
