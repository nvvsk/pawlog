const express = require('express');
const db = require('../db');
const { makeUploader, relPath, deleteFileSafe } = require('./_upload');

const router = express.Router();
const recordUpload = makeUploader('records');

const VALID_TYPES = new Set(['vet_visit', 'vaccine', 'medication', 'grooming', 'other']);

function fullRecord(id) {
  const r = db.prepare('SELECT * FROM records WHERE id = ?').get(id);
  if (!r) return null;
  r.details = db.prepare('SELECT product_name, identifier, next_due_date FROM record_details WHERE record_id = ?').get(id) || null;
  r.photos = db.prepare('SELECT id, file_path, uploaded_at FROM record_photos WHERE record_id = ? ORDER BY uploaded_at').all(id);
  r.vitals = db.prepare('SELECT id, weight_kg, temperature_f FROM vitals WHERE source_record_id = ? LIMIT 1').get(id) || null;
  return r;
}

router.get('/pets/:id/records', (req, res) => {
  const petId = +req.params.id;
  const rows = db.prepare('SELECT id FROM records WHERE pet_id = ? ORDER BY date DESC, id DESC').all(petId);
  res.json(rows.map((row) => fullRecord(row.id)));
});

router.get('/records/:id', (req, res) => {
  const r = fullRecord(+req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json(r);
});

router.post('/pets/:id/records', recordUpload.array('photos', 12), (req, res) => {
  const petId = +req.params.id;
  const pet = db.prepare('SELECT id FROM pets WHERE id = ?').get(petId);
  if (!pet) return res.status(404).json({ error: 'Pet not found' });

  const { date, type, notes, product_name, identifier, next_due_date, weight_kg, temperature_f } = req.body || {};
  if (!date || !VALID_TYPES.has(type)) return res.status(400).json({ error: 'date and valid type required' });

  const tx = db.transaction(() => {
    const info = db
      .prepare('INSERT INTO records (pet_id, date, type, notes) VALUES (?, ?, ?, ?)')
      .run(petId, date, type, notes || null);
    const recordId = info.lastInsertRowid;

    if (type === 'vaccine' || type === 'medication' || product_name || identifier || next_due_date) {
      db.prepare(
        'INSERT INTO record_details (record_id, product_name, identifier, next_due_date) VALUES (?, ?, ?, ?)'
      ).run(recordId, product_name || null, identifier || null, next_due_date || null);
    }

    if (req.files && req.files.length) {
      const stmt = db.prepare('INSERT INTO record_photos (record_id, file_path) VALUES (?, ?)');
      for (const f of req.files) stmt.run(recordId, relPath(f));
    }

    const w = weight_kg !== undefined && weight_kg !== '' ? parseFloat(weight_kg) : null;
    const t = temperature_f !== undefined && temperature_f !== '' ? parseFloat(temperature_f) : null;
    if ((w !== null && !isNaN(w)) || (t !== null && !isNaN(t))) {
      db.prepare(
        'INSERT INTO vitals (pet_id, measured_at, weight_kg, temperature_f, source_record_id) VALUES (?, ?, ?, ?, ?)'
      ).run(petId, date, w, t, recordId);
    }

    return recordId;
  });

  const id = tx();
  res.json({ id });
});

router.put('/records/:id', recordUpload.array('photos', 12), (req, res) => {
  const id = +req.params.id;
  const existing = db.prepare('SELECT * FROM records WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const { date, type, notes, product_name, identifier, next_due_date, weight_kg, temperature_f } = req.body || {};
  if (!date || !VALID_TYPES.has(type)) return res.status(400).json({ error: 'date and valid type required' });

  const tx = db.transaction(() => {
    db.prepare('UPDATE records SET date = ?, type = ?, notes = ? WHERE id = ?').run(date, type, notes || null, id);

    const hasDetails = product_name || identifier || next_due_date || type === 'vaccine' || type === 'medication';
    if (hasDetails) {
      const existingDetails = db.prepare('SELECT id FROM record_details WHERE record_id = ?').get(id);
      if (existingDetails) {
        db.prepare(
          'UPDATE record_details SET product_name = ?, identifier = ?, next_due_date = ? WHERE record_id = ?'
        ).run(product_name || null, identifier || null, next_due_date || null, id);
      } else {
        db.prepare(
          'INSERT INTO record_details (record_id, product_name, identifier, next_due_date) VALUES (?, ?, ?, ?)'
        ).run(id, product_name || null, identifier || null, next_due_date || null);
      }
    } else {
      db.prepare('DELETE FROM record_details WHERE record_id = ?').run(id);
    }

    if (req.files && req.files.length) {
      const stmt = db.prepare('INSERT INTO record_photos (record_id, file_path) VALUES (?, ?)');
      for (const f of req.files) stmt.run(id, relPath(f));
    }

    const w = weight_kg !== undefined && weight_kg !== '' ? parseFloat(weight_kg) : null;
    const t = temperature_f !== undefined && temperature_f !== '' ? parseFloat(temperature_f) : null;
    const linkedVitals = db.prepare('SELECT id FROM vitals WHERE source_record_id = ?').get(id);
    if ((w !== null && !isNaN(w)) || (t !== null && !isNaN(t))) {
      if (linkedVitals) {
        db.prepare(
          'UPDATE vitals SET measured_at = ?, weight_kg = ?, temperature_f = ? WHERE id = ?'
        ).run(date, w, t, linkedVitals.id);
      } else {
        db.prepare(
          'INSERT INTO vitals (pet_id, measured_at, weight_kg, temperature_f, source_record_id) VALUES (?, ?, ?, ?, ?)'
        ).run(existing.pet_id, date, w, t, id);
      }
    } else if (linkedVitals) {
      db.prepare('DELETE FROM vitals WHERE id = ?').run(linkedVitals.id);
    }
  });

  tx();
  res.json({ ok: true });
});

router.delete('/records/:id', (req, res) => {
  const id = +req.params.id;
  const rec = db.prepare('SELECT id FROM records WHERE id = ?').get(id);
  if (!rec) return res.status(404).json({ error: 'Not found' });

  const photos = db.prepare('SELECT file_path FROM record_photos WHERE record_id = ?').all(id);
  db.prepare('DELETE FROM records WHERE id = ?').run(id);
  for (const p of photos) deleteFileSafe(p.file_path);

  res.json({ ok: true });
});

// Due Soon
router.get('/pets/:id/due-soon', (req, res) => {
  const petId = +req.params.id;
  const days = Math.min(parseInt(req.query.days || '60', 10), 365);
  const now = new Date();
  const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const rows = db
    .prepare(
      `SELECT r.id AS record_id, r.date, r.type, r.notes,
              rd.product_name, rd.identifier, rd.next_due_date
       FROM records r
       JOIN record_details rd ON rd.record_id = r.id
       WHERE r.pet_id = ?
         AND rd.next_due_date IS NOT NULL
         AND rd.next_due_date <= ?
       ORDER BY rd.next_due_date ASC`
    )
    .all(petId, cutoff.toISOString().slice(0, 10));
  res.json(rows);
});

module.exports = router;
