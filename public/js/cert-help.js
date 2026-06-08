(function () {
  const tabs = document.querySelectorAll('.cert-tab');
  const panels = document.querySelectorAll('.cert-panel');

  function show(platform) {
    tabs.forEach((t) => t.classList.toggle('active', t.dataset.platform === platform));
    panels.forEach((p) => {
      p.hidden = p.dataset.platform !== platform;
    });
  }

  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.platform)));

  // Default tab from the user's platform.
  const ua = navigator.userAgent || '';
  let initial = 'ios';
  if (/Android/i.test(ua)) initial = 'android';
  else if (/iPhone|iPad|iPod/i.test(ua)) initial = 'ios';
  else if (/Macintosh|Mac OS X/i.test(ua)) initial = 'macos';
  else if (/Windows/i.test(ua)) initial = 'windows';
  show(initial);

  // Populate cert metadata so users can confirm fingerprint before trusting.
  fetch('/cert/info')
    .then((r) => (r.ok ? r.json() : null))
    .then((info) => {
      if (!info) return;
      const el = document.getElementById('cert-info');
      if (!el) return;
      const notAfter = info.notAfter ? new Date(info.notAfter).toLocaleDateString() : '?';
      el.innerHTML =
        `<strong>Common name:</strong> ${escapeHtml(info.commonName || '?')} &nbsp;·&nbsp; ` +
        `<strong>Valid until:</strong> ${escapeHtml(notAfter)}<br />` +
        `<strong>SHA-256 fingerprint:</strong> <code>${escapeHtml(info.sha256 || '?')}</code>`;
    })
    .catch(() => {
      const el = document.getElementById('cert-info');
      if (el) el.textContent = '';
    });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }
})();
