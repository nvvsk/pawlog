(function () {
  function injectModal() {
    if (document.getElementById('change-password-modal')) return;
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'change-password-modal';
    modal.hidden = true;
    modal.innerHTML =
      '<div class="modal-content">' +
        '<h2>Change Password</h2>' +
        '<form id="change-password-form" autocomplete="off">' +
          '<label>Current password' +
            '<input type="password" name="currentPassword" autocomplete="current-password" required />' +
          '</label>' +
          '<label>New password (min 8 chars)' +
            '<input type="password" name="newPassword" autocomplete="new-password" minlength="8" required />' +
          '</label>' +
          '<label>Confirm new password' +
            '<input type="password" name="confirm" autocomplete="new-password" minlength="8" required />' +
          '</label>' +
          '<div class="modal-actions">' +
            '<button type="button" class="secondary" data-close>Cancel</button>' +
            '<button type="submit" class="primary">Update</button>' +
          '</div>' +
          '<p class="error" id="change-password-error" hidden></p>' +
          '<p class="muted small" id="change-password-success" hidden>Password updated.</p>' +
        '</form>' +
      '</div>';
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
    modal.querySelector('[data-close]').addEventListener('click', () => { modal.hidden = true; });

    modal.querySelector('#change-password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const errEl = document.getElementById('change-password-error');
      const okEl = document.getElementById('change-password-success');
      errEl.hidden = true; okEl.hidden = true;

      const fd = new FormData(form);
      const currentPassword = fd.get('currentPassword');
      const newPassword = fd.get('newPassword');
      const confirm = fd.get('confirm');
      if (newPassword !== confirm) {
        errEl.textContent = 'New passwords do not match.';
        errEl.hidden = false;
        return;
      }

      const submitBtn = form.querySelector('button[type=submit]');
      submitBtn.disabled = true;
      try {
        const res = await fetch('/api/auth/change-password', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'Could not update password');
        form.reset();
        okEl.hidden = false;
        setTimeout(() => { modal.hidden = true; okEl.hidden = true; }, 1200);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const link = document.getElementById('change-password');
    if (!link) return;
    link.addEventListener('click', (e) => {
      e.preventDefault();
      injectModal();
      document.getElementById('change-password-modal').hidden = false;
      const first = document.querySelector('#change-password-form input[name=currentPassword]');
      if (first) first.focus();
    });
  });
})();
