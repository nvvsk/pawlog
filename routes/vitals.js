const express = require('express');
const db = require('../db');

const router = express.Router();

router.get('/pets/:id/vitals', (req, res) => {
  const petId = +req.params.id;
  const rows = db
    .prepare(
      `SELECT v.*, r.date AS source_record_date
       FROM vitals v
       LEFT JOIN records r ON r.id = v.source_record_id
       WHERE v.pet_id = ?
       ORDER BY v.measured_at ASC, v.id ASC`
    )
    .all(petId);
  res.json(rows);
});

router.get('/pets/:id/vitals/standalone', (req, res) => {
  const petId = +req.params.id;
  const rows = db
    .prepare('SELECT * FROM vitals WHERE pet_id = ? AND source_record_id IS NULL ORDER BY measured_at DESC, id DESC')
    .all(petId);
  res.json(rows);
});

router.post('/pets/:id/vitals', (req, res) => {
  const petId = +req.params.id;
  const pet = db.prepare('SELECT id FROM pets WHERE id = ?').get(petId);
  if (!pet) return res.status(404).json({ error: 'Pet not found' });
  const { measured_at, weight_kg, temperature_f, notes } = req.body || {};
  if (!measured_at) return res.status(400).json({ error: 'measured_at required' });
  const w = weight_kg !== undefined && weight_kg !== '' && weight_kg !== null ? parseFloat(weight_kg) : null;
  const t = temperature_f !== undefined && temperature_f !== '' && temperature_f !== null ? parseFloat(temperature_f) : null;
  if (w === null && t === null) return res.status(400).json({ error: 'weight or temperature required' });
  const info = db
    .prepare(
      'INSERT INTO vitals (pet_id, measured_at, weight_kg, temperature_f, notes) VALUES (?, ?, ?, ?, ?)'
    )
    .run(petId, measured_at, w, t, notes || null);
  res.json({ id: info.lastInsertRowid });
});

router.put('/vitals/:id', (req, res) => {
  const id = +req.params.id;
  const row = db.prepare('SELECT * FROM vitals WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  if (row.source_record_id) return res.status(400).json({ error: 'Edit linked vitals via the source record' });
  const { measured_at, weight_kg, temperature_f, notes } = req.body || {};
  if (!measured_at) return res.status(400).json({ error: 'measured_at required' });
  const w = weight_kg !== undefined && weight_kg !== '' && weight_kg !== null ? parseFloat(weight_kg) : null;
  const t = temperature_f !== undefined && temperature_f !== '' && temperature_f !== null ? parseFloat(temperature_f) : null;
  db.prepare('UPDATE vitals SET measured_at = ?, weight_kg = ?, temperature_f = ?, notes = ? WHERE id = ?').run(
    measured_at,
    w,
    t,
    notes || null,
    id
  );
  res.json({ ok: true });
});

router.delete('/vitals/:id', (req, res) => {
  const id = +req.params.id;
  const row = db.prepare('SELECT * FROM vitals WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  if (row.source_record_id) return res.status(400).json({ error: 'Delete linked vitals via the source record' });
  db.prepare('DELETE FROM vitals WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
