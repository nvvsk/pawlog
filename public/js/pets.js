document.addEventListener('DOMContentLoaded', async () => {
  if (!(await Pawlog.checkAuth())) return;
  await load();
  document.getElementById('add-pet-btn').addEventListener('click', () => openPetModal());
  document.getElementById('pet-form').addEventListener('submit', onSubmit);
});

async function load() {
  const pets = await Pawlog.api('/api/pets');
  const list = document.getElementById('pets-list');
  list.innerHTML = '';
  document.getElementById('empty').hidden = pets.length > 0;
  for (const p of pets) list.appendChild(card(p));
}

function card(p) {
  const photoSrc = p.current_photo ? '/' + p.current_photo : null;
  return Pawlog.el('div', { class: 'pet-card' }, [
    Pawlog.el('div', { class: 'thumb' }, photoSrc
      ? [Pawlog.el('img', { src: photoSrc, alt: p.name })]
      : ['No photo']),
    Pawlog.el('h3', {}, [Pawlog.el('a', { href: `/pet/${p.id}` }, [p.name])]),
    Pawlog.el('div', { class: 'meta' }, [
      `${p.species}${p.dob ? ' • ' + Pawlog.ageFromDob(p.dob) : ''}`,
    ]),
    Pawlog.el('div', { class: 'meta' }, [`${p.record_count} record${p.record_count === 1 ? '' : 's'}`]),
    Pawlog.el('div', { class: 'actions' }, [
      Pawlog.el('button', { onclick: () => openPetModal(p) }, ['Edit']),
      Pawlog.el('button', { class: 'danger', onclick: () => onDelete(p) }, ['Delete']),
    ]),
  ]);
}

function openPetModal(pet) {
  const form = document.getElementById('pet-form');
  form.reset();
  Pawlog.showError('pet-error', null);
  form.id.value = pet ? pet.id : '';
  document.getElementById('pet-modal-title').textContent = pet ? 'Edit Pet' : 'Add Pet';
  if (pet) {
    form.name.value = pet.name || '';
    form.species.value = pet.species || '';
    form.dob.value = pet.dob || '';
  }
  Pawlog.openModal('pet-modal');
}

async function onSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const id = form.id.value;
  const fd = new FormData(form);
  fd.delete('id');
  // Remove empty photo field on edit (so PUT works either way)
  if (!fd.get('photo') || !fd.get('photo').name) fd.delete('photo');
  try {
    if (id) {
      await Pawlog.api(`/api/pets/${id}`, { method: 'PUT', body: fd });
    } else {
      await Pawlog.api('/api/pets', { method: 'POST', body: fd });
    }
    Pawlog.closeModal('pet-modal');
    await load();
  } catch (err) {
    Pawlog.showError('pet-error', err.message);
  }
}

async function onDelete(p) {
  const warn = p.record_count > 0 ? `\n\n${p.name} has ${p.record_count} record(s). These will be deleted too.` : '';
  if (!confirm(`Delete ${p.name}?${warn}`)) return;
  try {
    await Pawlog.api(`/api/pets/${p.id}`, { method: 'DELETE' });
    await load();
  } catch (err) {
    alert(err.message);
  }
}
