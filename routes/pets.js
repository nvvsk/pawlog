const express = require('express');
const db = require('../db');
const { makeUploader, relPath, deleteFileSafe } = require('./_upload');

const router = express.Router();
const petUpload = makeUploader('pets');

function currentPhotoFor(petId) {
  return db
    .prepare('SELECT file_path FROM pet_photos WHERE pet_id = ? AND is_current = 1 ORDER BY uploaded_at DESC LIMIT 1')
    .get(petId);
}

router.get('/pets', (req, res) => {
  const pets = db.prepare('SELECT * FROM pets ORDER BY name COLLATE NOCASE').all();
  for (const p of pets) {
    const photo = currentPhotoFor(p.id);
    p.current_photo = photo ? photo.file_path : null;
    const counts = db.prepare('SELECT COUNT(*) AS n FROM records WHERE pet_id = ?').get(p.id);
    p.record_count = counts.n;
  }
  res.json(pets);
});

router.get('/pets/:id', (req, res) => {
  const id = +req.params.id;
  const pet = db.prepare('SELECT * FROM pets WHERE id = ?').get(id);
  if (!pet) return res.status(404).json({ error: 'Not found' });
  const photo = currentPhotoFor(id);
  pet.current_photo = photo ? photo.file_path : null;
  res.json(pet);
});

router.post('/pets', petUpload.single('photo'), (req, res) => {
  const { name, species, dob } = req.body || {};
  if (!name || !species) return res.status(400).json({ error: 'name and species required' });
  const info = db
    .prepare('INSERT INTO pets (name, species, dob) VALUES (?, ?, ?)')
    .run(name.trim(), species.trim(), dob || null);
  const petId = info.lastInsertRowid;
  if (req.file) {
    db.prepare('INSERT INTO pet_photos (pet_id, file_path, is_current) VALUES (?, ?, 1)').run(petId, relPath(req.file));
  }
  res.json({ id: petId });
});

router.put('/pets/:id', petUpload.single('photo'), (req, res) => {
  const id = +req.params.id;
  const pet = db.prepare('SELECT id FROM pets WHERE id = ?').get(id);
  if (!pet) return res.status(404).json({ error: 'Not found' });
  const { name, species, dob } = req.body || {};
  if (!name || !species) return res.status(400).json({ error: 'name and species required' });
  db.prepare('UPDATE pets SET name = ?, species = ?, dob = ? WHERE id = ?').run(
    name.trim(),
    species.trim(),
    dob || null,
    id
  );
  if (req.file) {
    db.prepare('UPDATE pet_photos SET is_current = 0 WHERE pet_id = ?').run(id);
    db.prepare('INSERT INTO pet_photos (pet_id, file_path, is_current) VALUES (?, ?, 1)').run(id, relPath(req.file));
  }
  res.json({ ok: true });
});

router.delete('/pets/:id', (req, res) => {
  const id = +req.params.id;
  const pet = db.prepare('SELECT id FROM pets WHERE id = ?').get(id);
  if (!pet) return res.status(404).json({ error: 'Not found' });

  const photos = db.prepare('SELECT file_path FROM pet_photos WHERE pet_id = ?').all(id);
  const recPhotos = db
    .prepare('SELECT rp.file_path FROM record_photos rp JOIN records r ON r.id = rp.record_id WHERE r.pet_id = ?')
    .all(id);

  db.prepare('DELETE FROM pets WHERE id = ?').run(id);

  for (const p of photos) deleteFileSafe(p.file_path);
  for (const p of recPhotos) deleteFileSafe(p.file_path);

  res.json({ ok: true });
});

module.exports = router;
