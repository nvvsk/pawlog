document.addEventListener('DOMContentLoaded', async () => {
  if (!(await Pawlog.checkAuth())) return;
  const petId = parseInt(window.location.pathname.split('/').pop(), 10);
  if (!petId) { window.location.href = '/pets'; return; }

  await loadPetHeader(petId);
  await loadPhotos(petId);
  bindTabs();
  bindPhotoUpload(petId);

  await PawlogRecords.init({
    petId,
    onChange: () => { loadDueSoon(petId); PawlogVitals.reload(); },
  });
  await PawlogVitals.init({ petId });
  await loadDueSoon(petId);

  window.addEventListener('resize', () => {
    if (document.getElementById('tab-vitals').classList.contains('active')) {
      PawlogVitals.reload();
    }
  });
});

async function loadPetHeader(petId) {
  try {
    const pet = await Pawlog.api(`/api/pets/${petId}`);
    document.title = `Pawlog — ${pet.name}`;
    const head = document.getElementById('pet-header');
    head.innerHTML = '';
    const photo = Pawlog.el('div', { class: 'photo' }, pet.current_photo
      ? [Pawlog.el('img', { src: '/' + pet.current_photo, alt: pet.name })]
      : []);
    const info = Pawlog.el('div', {}, [
      Pawlog.el('h1', {}, [pet.name]),
      Pawlog.el('div', { class: 'meta' }, [
        `${pet.species}${pet.dob ? ' • Born ' + Pawlog.fmtDate(pet.dob) + ' (' + Pawlog.ageFromDob(pet.dob) + ')' : ''}`,
      ]),
    ]);
    head.appendChild(photo);
    head.appendChild(info);
  } catch (e) {
    if (e.message !== 'Not authenticated') alert(e.message);
  }
}

async function loadPhotos(petId) {
  const photos = await Pawlog.api(`/api/pets/${petId}/photos`);
  const wrap = document.getElementById('photo-history');
  wrap.innerHTML = '';
  if (!photos.length) {
    wrap.appendChild(Pawlog.el('span', { class: 'muted' }, ['No photos yet.']));
    return;
  }
  for (const p of photos) {
    const thumb = Pawlog.el('div', { class: 'thumb' }, [
      Pawlog.el('a', { href: '/' + p.file_path, target: '_blank' }, [
        Pawlog.el('img', { src: '/' + p.file_path, alt: '' }),
      ]),
    ]);
    if (p.is_current) thumb.appendChild(Pawlog.el('span', { class: 'current' }, ['Current']));
    const x = Pawlog.el('span', { class: 'x', title: 'Delete photo' }, ['×']);
    x.addEventListener('click', async (e) => {
      e.preventDefault();
      if (!confirm('Delete this photo?')) return;
      try {
        await Pawlog.api(`/api/pet-photos/${p.id}`, { method: 'DELETE' });
        await loadPhotos(petId);
        await loadPetHeader(petId);
      } catch (err) { alert(err.message); }
    });
    thumb.appendChild(x);
    wrap.appendChild(thumb);
  }
}

function bindTabs() {
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.tab;
      document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
      if (name === 'vitals') PawlogVitals.reload();
    });
  });
}

function bindPhotoUpload(petId) {
  const input = document.getElementById('photo-upload');
  input.addEventListener('change', async () => {
    if (!input.files || !input.files[0]) return;
    const fd = new FormData();
    fd.append('photo', input.files[0]);
    try {
      await Pawlog.api(`/api/pets/${petId}/photos`, { method: 'POST', body: fd });
      input.value = '';
      await loadPhotos(petId);
      await loadPetHeader(petId);
    } catch (e) { alert(e.message); }
  });
}

async function loadDueSoon(petId) {
  try {
    const rows = await Pawlog.api(`/api/pets/${petId}/due-soon`);
    const tbody = document.querySelector('#due-table tbody');
    tbody.innerHTML = '';
    document.getElementById('due-empty').hidden = rows.length > 0;
    for (const r of rows) {
      const tr = Pawlog.el('tr');
      tr.innerHTML = `
        <td>${Pawlog.fmtDate(r.next_due_date)}</td>
        <td><span class="type-pill">${Pawlog.typeLabel(r.type)}</span></td>
        <td>${escapeHtml(r.product_name || '')}</td>
        <td>${escapeHtml(r.identifier || '')}</td>
        <td>${escapeHtml(r.notes || '')}</td>
      `;
      tbody.appendChild(tr);
    }
  } catch (e) {
    if (e.message !== 'Not authenticated') console.error(e);
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
