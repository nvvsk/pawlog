// Cert / network failure detection.
//
// Note: We cannot directly catch the browser's "your connection is not private"
// page from JavaScript — by the time JS runs, the user has already clicked
// through it (or didn't reach us at all). But we CAN catch the downstream
// symptoms: failed service-worker registrations and failed fetches due to
// TLS distrust on subresources or fetch() calls.
//
// When we detect a likely SSL/network problem, we show a non-blocking banner
// that links to /cert-help.

(function () {
  const DISMISS_KEY = 'pawlog.certBannerDismissedAt';
  const DISMISS_TTL_MS = 24 * 60 * 60 * 1000; // re-show after 24h

  function recentlyDismissed() {
    try {
      const t = parseInt(localStorage.getItem(DISMISS_KEY) || '0', 10);
      return t && Date.now() - t < DISMISS_TTL_MS;
    } catch (_) {
      return false;
    }
  }

  function markDismissed() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch (_) {}
  }

  function showBanner(message) {
    if (document.getElementById('pawlog-cert-banner')) return;
    if (recentlyDismissed()) return;
    if (location.pathname === '/cert-help') return;

    const banner = document.createElement('div');
    banner.id = 'pawlog-cert-banner';
    banner.className = 'cert-banner';
    banner.setAttribute('role', 'alert');
    banner.innerHTML =
      '<div class="cert-banner-icon" aria-hidden="true">⚠️</div>' +
      '<div class="cert-banner-body">' +
        '<strong>Connection issue detected</strong>' +
        '<div class="cert-banner-msg"></div>' +
      '</div>' +
      '<a class="button primary cert-banner-cta" href="/cert-help">Fix SSL / Install certificate</a>' +
      '<button class="cert-banner-close" aria-label="Dismiss">✕</button>';
    banner.querySelector('.cert-banner-msg').textContent = message;
    banner.querySelector('.cert-banner-close').addEventListener('click', () => {
      markDismissed();
      banner.remove();
    });
    document.body.appendChild(banner);
  }

  function isLikelyCertOrNetwork(err) {
    if (!err) return false;
    const msg = (err && (err.message || err.toString())) || '';
    // TypeError + "Failed to fetch" / "Load failed" is the typical browser
    // fingerprint for blocked / untrusted TLS, blocked mixed content, or DNS.
    if (/Failed to fetch|Load failed|NetworkError|net::ERR_|SSL|certificate|TLS/i.test(msg)) return true;
    if (err.name === 'TypeError' && /fetch/i.test(msg)) return true;
    return false;
  }

  // 1. Service-worker registration failures — common when the cert isn't trusted
  //    (Chrome refuses to register SWs over a connection it considers insecure,
  //    even after the user clicks through the warning).
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready.catch(() => {
      // ready promise rejects very rarely; the install path below is the main signal.
    });
  }
  window.addEventListener('error', (ev) => {
    if (ev && ev.message && /service.?worker/i.test(ev.message) && /insecure|register|SSL|certificate/i.test(ev.message)) {
      showBanner('The service worker could not be registered. This usually means the SSL certificate is not trusted on this device.');
    }
  });

  // 2. Wrap fetch so we can spot SSL/network errors on same-origin requests.
  const originalFetch = window.fetch ? window.fetch.bind(window) : null;
  if (originalFetch) {
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const sameOrigin = !url || url.startsWith('/') || url.startsWith(location.origin);
      return originalFetch(input, init).catch((err) => {
        if (sameOrigin && isLikelyCertOrNetwork(err)) {
          showBanner('A request to the Pawlog server failed. If you keep seeing SSL warnings, install the Pawlog certificate to fix it.');
        }
        throw err;
      });
    };
  }

  // 3. Unhandled promise rejections often surface fetch failures the page didn't catch.
  window.addEventListener('unhandledrejection', (ev) => {
    if (isLikelyCertOrNetwork(ev.reason)) {
      showBanner('A network request failed. If you see SSL warnings, install the Pawlog certificate.');
    }
  });

  // 4. Surface a hint when the user is online but the server is unreachable.
  window.addEventListener('offline', () => {
    // Don't nag for plain offline state — service worker handles that.
  });
})();
