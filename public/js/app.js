// Shared frontend utilities + auth gate
(function () {
  async function checkAuth() {
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (res.status === 401) {
        window.location.href = '/login';
        return false;
      }
      return true;
    } catch (e) {
      window.location.href = '/login';
      return false;
    }
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, { credentials: 'same-origin', ...opts });
    if (res.status === 401) {
      window.location.href = '/login';
      throw new Error('Not authenticated');
    }
    const ct = res.headers.get('content-type') || '';
    const body = ct.includes('json') ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (body && body.error) || (typeof body === 'string' ? body : 'Request failed');
      throw new Error(msg);
    }
    return body;
  }

  function el(tag, attrs = {}, children = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') e.className = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, '');
      else if (v === false || v == null) {/* skip */}
      else e.setAttribute(k, v);
    }
    for (const c of [].concat(children)) {
      if (c == null) continue;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return e;
  }

  function fmtDate(s) {
    if (!s) return '';
    // Accept YYYY-MM-DD or ISO timestamps
    const d = s.length === 10 ? new Date(s + 'T00:00:00') : new Date(s);
    if (isNaN(d)) return s;
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function ageFromDob(dob) {
    if (!dob) return '';
    const d = new Date(dob);
    if (isNaN(d)) return '';
    const now = new Date();
    let years = now.getFullYear() - d.getFullYear();
    let months = now.getMonth() - d.getMonth();
    if (now.getDate() < d.getDate()) months--;
    if (months < 0) { years--; months += 12; }
    if (years > 0) return `${years}y ${months}m`;
    return `${months}m`;
  }

  function typeLabel(t) {
    return ({
      vet_visit: 'Vet Visit',
      vaccine: 'Vaccine',
      medication: 'Medication',
      grooming: 'Grooming',
      other: 'Other',
    })[t] || t;
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.hidden = false;
  }
  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.hidden = true;
  }

  function bindModalClosers() {
    document.querySelectorAll('.modal').forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m) m.hidden = true;
      });
      m.querySelectorAll('[data-close]').forEach((b) => {
        b.addEventListener('click', () => (m.hidden = true));
      });
    });
  }

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {}
    window.location.href = '/login';
  }

  function bindLogout() {
    const l = document.getElementById('logout');
    if (l) l.addEventListener('click', (e) => { e.preventDefault(); logout(); });
  }

  function todayStr() {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${dd}`;
  }

  function showError(elId, msg) {
    const e = document.getElementById(elId);
    if (!e) return;
    if (msg) { e.textContent = msg; e.hidden = false; }
    else { e.textContent = ''; e.hidden = true; }
  }

  window.Pawlog = {
    checkAuth, api, el, fmtDate, ageFromDob, typeLabel,
    openModal, closeModal, bindModalClosers, bindLogout, todayStr, showError,
  };

  document.addEventListener('DOMContentLoaded', () => {
    checkAuth().then((ok) => {
      if (!ok) return;
      bindLogout();
      bindModalClosers();
    });
  });
})();
