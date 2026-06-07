// Records module — exposes window.PawlogRecords for the pet-detail orchestrator.
window.PawlogRecords = (function () {
  let petId = null;
  let records = [];
  let onChange = null;

  function init(opts) {
    petId = opts.petId;
    onChange = opts.onChange || (() => {});
    document.getElementById('add-record-btn').addEventListener('click', () => openModal());
    document.getElementById('record-form').addEventListener('submit', onSubmit);
    document.getElementById('record-type').addEventListener('change', updateDetailsVisibility);
    return reload();
  }

  async function reload() {
    records = await Pawlog.api(`/api/pets/${petId}/records`);
    render();
    onChange();
  }

  function render() {
    const tbody = document.querySelector('#records-table tbody');
    tbody.innerHTML = '';
    document.getElementById('records-empty').hidden = records.length > 0;
    for (const r of records) {
      const productCell = r.details && (r.details.product_name || r.details.identifier)
        ? `${r.details.product_name || ''}${r.details.identifier ? ' (' + r.details.identifier + ')' : ''}`
        : '';
      const nextDue = r.details && r.details.next_due_date ? Pawlog.fmtDate(r.details.next_due_date) : '';
      const vitalsCell = r.vitals
        ? [
            r.vitals.weight_kg != null ? `${r.vitals.weight_kg} kg` : null,
            r.vitals.temperature_f != null ? `${r.vitals.temperature_f}°F` : null,
          ].filter(Boolean).join(' / ')
        : '';
      const photosCell = r.photos.length
        ? r.photos.slice(0, 4).map((p) =>
            `<a class="thumb-mini" href="/${p.file_path}" target="_blank"><img src="/${p.file_path}" alt=""></a>`
          ).join('') + (r.photos.length > 4 ? ` +${r.photos.length - 4}` : '')
        : '';
      const tr = Pawlog.el('tr');
      tr.innerHTML = `
        <td>${Pawlog.fmtDate(r.date)}</td>
        <td><span class="type-pill">${Pawlog.typeLabel(r.type)}</span></td>
        <td>${escapeHtml(productCell)}</td>
        <td>${nextDue}</td>
        <td>${escapeHtml(r.notes || '')}</td>
        <td>${vitalsCell}</td>
        <td>${photosCell}</td>
        <td></td>
      `;
      const actionsTd = tr.lastElementChild;
      actionsTd.appendChild(Pawlog.el('div', { class: 'row-actions' }, [
        Pawlog.el('button', { onclick: () => openModal(r) }, ['Edit']),
        Pawlog.el('button', { class: 'danger', onclick: () => onDelete(r) }, ['Delete']),
      ]));
      tbody.appendChild(tr);
    }
  }

  function updateDetailsVisibility() {
    const t = document.getElementById('record-type').value;
    const block = document.getElementById('details-block');
    block.style.display = (t === 'vaccine' || t === 'medication') ? '' : '';
    // Always show — details are optional for any type per spec, but emphasize on vaccine/medication
  }

  function openModal(rec) {
    const form = document.getElementById('record-form');
    form.reset();
    Pawlog.showError('record-error', null);
    document.getElementById('existing-photos').innerHTML = '';
    document.getElementById('record-modal-title').textContent = rec ? 'Edit Record' : 'Add Record';
    form.id.value = rec ? rec.id : '';
    if (rec) {
      form.date.value = rec.date || '';
      form.type.value = rec.type;
      form.notes.value = rec.notes || '';
      if (rec.details) {
        form.product_name.value = rec.details.product_name || '';
        form.identifier.value = rec.details.identifier || '';
        form.next_due_date.value = rec.details.next_due_date || '';
      }
      if (rec.vitals) {
        if (rec.vitals.weight_kg != null) form.weight_kg.value = rec.vitals.weight_kg;
        if (rec.vitals.temperature_f != null) form.temperature_f.value = rec.vitals.temperature_f;
      }
      renderExistingPhotos(rec.photos);
    } else {
      form.date.value = Pawlog.todayStr();
    }
    updateDetailsVisibility();
    Pawlog.openModal('record-modal');
  }

  function renderExistingPhotos(photos) {
    const wrap = document.getElementById('existing-photos');
    wrap.innerHTML = '';
    for (const p of photos) {
      const thumb = Pawlog.el('div', { class: 'thumb' }, [
        Pawlog.el('img', { src: '/' + p.file_path, alt: '' }),
      ]);
      const x = Pawlog.el('span', { class: 'x', title: 'Delete photo' }, ['×']);
      x.addEventListener('click', async () => {
        if (!confirm('Delete this photo?')) return;
        try {
          await Pawlog.api(`/api/record-photos/${p.id}`, { method: 'DELETE' });
          thumb.remove();
        } catch (e) { alert(e.message); }
      });
      thumb.appendChild(x);
      wrap.appendChild(thumb);
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const id = form.id.value;
    const fd = new FormData(form);
    fd.delete('id');
    const photosField = form.querySelector('input[name=photos]');
    if (!photosField.files || !photosField.files.length) fd.delete('photos');
    try {
      if (id) await Pawlog.api(`/api/records/${id}`, { method: 'PUT', body: fd });
      else await Pawlog.api(`/api/pets/${petId}/records`, { method: 'POST', body: fd });
      Pawlog.closeModal('record-modal');
      await reload();
    } catch (err) {
      Pawlog.showError('record-error', err.message);
    }
  }

  async function onDelete(r) {
    if (!confirm(`Delete this record from ${Pawlog.fmtDate(r.date)}? Linked photos and vitals will also be removed.`)) return;
    try {
      await Pawlog.api(`/api/records/${r.id}`, { method: 'DELETE' });
      await reload();
    } catch (e) { alert(e.message); }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  return { init, reload };
})();
