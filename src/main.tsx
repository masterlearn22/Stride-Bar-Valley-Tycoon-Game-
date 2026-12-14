// Target Path: src/main.tsx
// Entry point aplikasi React + registrasi Service Worker PWA offline dengan dukungan subpath GitHub Pages.

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    navigator.serviceWorker.register(swUrl).catch(() => {
      // Abaikan apabila dijalankan lewat protokol file:// tanpa server HTTP
    });
  });
}
