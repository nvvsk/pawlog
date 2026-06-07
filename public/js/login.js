document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const errEl = document.getElementById('login-error');
  errEl.hidden = true;
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      errEl.textContent = body.error || 'Login failed';
      errEl.hidden = false;
      return;
    }
    window.location.href = '/';
  } catch (err) {
    errEl.textContent = err.message || 'Login failed';
    errEl.hidden = false;
  }
});
