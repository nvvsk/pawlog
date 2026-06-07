const express = require('express');
const db = require('../db');
const { makeUploader, relPath, deleteFileSafe } = require('./_upload');

const router = express.Router();
const petUpload = makeUploader('pets');
const recordUpload = makeUploader('records');

router.get('/pets/:id/photos', (req, res) => {
  const petId = +req.params.id;
  const rows = db
    .prepare('SELECT * FROM pet_photos WHERE pet_id = ? ORDER BY uploaded_at ASC, id ASC')
    .all(petId);
  res.json(rows);
});

router.post('/pets/:id/photos', petUpload.single('photo'), (req, res) => {
  const petId = +req.params.id;
  const pet = db.prepare('SELECT id FROM pets WHERE id = ?').get(petId);
  if (!pet) return res.status(404).json({ error: 'Pet not found' });
  if (!req.file) return res.status(400).json({ error: 'photo required' });
  db.prepare('UPDATE pet_photos SET is_current = 0 WHERE pet_id = ?').run(petId);
  const info = db
    .prepare('INSERT INTO pet_photos (pet_id, file_path, is_current) VALUES (?, ?, 1)')
    .run(petId, relPath(req.file));
  res.json({ id: info.lastInsertRowid });
});

router.delete('/pet-photos/:id', (req, res) => {
  const id = +req.params.id;
  const row = db.prepare('SELECT * FROM pet_photos WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM pet_photos WHERE id = ?').run(id);
  deleteFileSafe(row.file_path);
  if (row.is_current) {
    const latest = db
      .prepare('SELECT id FROM pet_photos WHERE pet_id = ? ORDER BY uploaded_at DESC LIMIT 1')
      .get(row.pet_id);
    if (latest) db.prepare('UPDATE pet_photos SET is_current = 1 WHERE id = ?').run(latest.id);
  }
  res.json({ ok: true });
});

router.get('/records/:id/photos', (req, res) => {
  const id = +req.params.id;
  const rows = db
    .prepare('SELECT * FROM record_photos WHERE record_id = ? ORDER BY uploaded_at ASC, id ASC')
    .all(id);
  res.json(rows);
});

router.post('/records/:id/photos', recordUpload.array('photos', 12), (req, res) => {
  const id = +req.params.id;
  const rec = db.prepare('SELECT id FROM records WHERE id = ?').get(id);
  if (!rec) return res.status(404).json({ error: 'Record not found' });
  if (!req.files || !req.files.length) return res.status(400).json({ error: 'photos required' });
  const stmt = db.prepare('INSERT INTO record_photos (record_id, file_path) VALUES (?, ?)');
  for (const f of req.files) stmt.run(id, relPath(f));
  res.json({ ok: true, count: req.files.length });
});

router.delete('/record-photos/:id', (req, res) => {
  const id = +req.params.id;
  const row = db.prepare('SELECT * FROM record_photos WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM record_photos WHERE id = ?').run(id);
  deleteFileSafe(row.file_path);
  res.json({ ok: true });
});

module.exports = router;
