document.getElementById('setup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const errEl = document.getElementById('setup-error');
  errEl.hidden = true;
  const username = (fd.get('username') || '').trim();
  const password = fd.get('password') || '';
  const confirm = fd.get('confirm') || '';
  if (password !== confirm) {
    errEl.textContent = 'Passwords do not match';
    errEl.hidden = false;
    return;
  }
  try {
    const res = await fetch('/api/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = body.error || 'Setup failed';
      errEl.hidden = false;
      return;
    }
    window.location.href = '/login';
  } catch (err) {
    errEl.textContent = err.message || 'Setup failed';
    errEl.hidden = false;
  }
});
