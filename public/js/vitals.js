window.PawlogVitals = (function () {
  let petId = null;
  let vitals = [];

  function init(opts) {
    petId = opts.petId;
    document.getElementById('add-vitals-btn').addEventListener('click', () => openModal());
    document.getElementById('vitals-form').addEventListener('submit', onSubmit);
    return reload();
  }

  async function reload() {
    vitals = await Pawlog.api(`/api/pets/${petId}/vitals`);
    render();
    renderCharts();
  }

  function render() {
    const tbody = document.querySelector('#vitals-table tbody');
    tbody.innerHTML = '';
    const display = [...vitals].sort((a, b) => (a.measured_at < b.measured_at ? 1 : -1));
    document.getElementById('vitals-empty').hidden = display.length > 0;
    for (const v of display) {
      const source = v.source_record_id
        ? `Visit on ${Pawlog.fmtDate(v.source_record_date || v.measured_at)}`
        : 'Manual entry';
      const tr = Pawlog.el('tr');
      tr.innerHTML = `
        <td>${Pawlog.fmtDate(v.measured_at)}</td>
        <td>${v.weight_kg ?? ''}</td>
        <td>${v.temperature_f ?? ''}</td>
        <td>${source}</td>
        <td>${escapeHtml(v.notes || '')}</td>
        <td></td>
      `;
      const actionsTd = tr.lastElementChild;
      if (v.source_record_id) {
        actionsTd.appendChild(Pawlog.el('span', { class: 'muted small' }, ['Edit via record']));
      } else {
        actionsTd.appendChild(Pawlog.el('div', { class: 'row-actions' }, [
          Pawlog.el('button', { onclick: () => openModal(v) }, ['Edit']),
          Pawlog.el('button', { class: 'danger', onclick: () => onDelete(v) }, ['Delete']),
        ]));
      }
      tbody.appendChild(tr);
    }
  }

  function renderCharts() {
    const sorted = [...vitals].sort((a, b) => (a.measured_at < b.measured_at ? -1 : 1));
    const weightPoints = sorted
      .filter((v) => v.weight_kg != null)
      .map((v) => ({ x: v.measured_at, y: v.weight_kg }));
    const tempPoints = sorted
      .filter((v) => v.temperature_f != null)
      .map((v) => ({ x: v.measured_at, y: v.temperature_f }));
    PawlogChart.draw(document.getElementById('weight-chart'), weightPoints, { color: '#2563eb' });
    PawlogChart.draw(document.getElementById('temp-chart'), tempPoints, { color: '#dc2626' });
  }

  function openModal(v) {
    const form = document.getElementById('vitals-form');
    form.reset();
    Pawlog.showError('vitals-error', null);
    document.getElementById('vitals-modal-title').textContent = v ? 'Edit Vitals Entry' : 'Add Vitals Entry';
    form.id.value = v ? v.id : '';
    if (v) {
      form.measured_at.value = (v.measured_at || '').slice(0, 10);
      if (v.weight_kg != null) form.weight_kg.value = v.weight_kg;
      if (v.temperature_f != null) form.temperature_f.value = v.temperature_f;
      form.notes.value = v.notes || '';
    } else {
      form.measured_at.value = Pawlog.todayStr();
    }
    Pawlog.openModal('vitals-modal');
  }

  async function onSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const id = form.id.value;
    const payload = {
      measured_at: form.measured_at.value,
      weight_kg: form.weight_kg.value || null,
      temperature_f: form.temperature_f.value || null,
      notes: form.notes.value || null,
    };
    try {
      if (id) {
        await Pawlog.api(`/api/vitals/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        await Pawlog.api(`/api/pets/${petId}/vitals`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }
      Pawlog.closeModal('vitals-modal');
      await reload();
    } catch (err) {
      Pawlog.showError('vitals-error', err.message);
    }
  }

  async function onDelete(v) {
    if (!confirm('Delete this vitals entry?')) return;
    try {
      await Pawlog.api(`/api/vitals/${v.id}`, { method: 'DELETE' });
      await reload();
    } catch (e) { alert(e.message); }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  return { init, reload };
})();
