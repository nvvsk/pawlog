// Register the service worker. Quietly fails if unsupported (older browsers, file://, etc).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
      console.warn('[pwa] service worker registration failed:', err);
    });
  });
}
