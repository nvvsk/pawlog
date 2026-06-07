const express = require('express');
const path = require('path');
const ExcelJS = require('exceljs');
const db = require('../db');

const router = express.Router();

function safeSheetName(name) {
  // Excel sheet name limit: 31 chars, no [ ] : * ? / \
  let s = (name || 'Pet').replace(/[\[\]\:\*\?\/\\]/g, '_').slice(0, 31);
  if (!s) s = 'Pet';
  return s;
}

function gatherPet(pet) {
  const records = db
    .prepare('SELECT * FROM records WHERE pet_id = ? ORDER BY date ASC, id ASC')
    .all(pet.id);
  for (const r of records) {
    r.details = db
      .prepare('SELECT product_name, identifier, next_due_date FROM record_details WHERE record_id = ?')
      .get(r.id) || null;
    r.photos = db
      .prepare('SELECT file_path, uploaded_at FROM record_photos WHERE record_id = ? ORDER BY uploaded_at')
      .all(r.id);
    r.linked_vitals = db
      .prepare('SELECT weight_kg, temperature_f FROM vitals WHERE source_record_id = ? LIMIT 1')
      .get(r.id) || null;
  }
  const standaloneVitals = db
    .prepare('SELECT * FROM vitals WHERE pet_id = ? AND source_record_id IS NULL ORDER BY measured_at ASC, id ASC')
    .all(pet.id);
  const photos = db
    .prepare('SELECT file_path, uploaded_at, is_current FROM pet_photos WHERE pet_id = ? ORDER BY uploaded_at ASC')
    .all(pet.id);
  return { records, standaloneVitals, photos };
}

router.get('/excel', async (req, res) => {
  try {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'pawlog';
    wb.created = new Date();

    const pets = db.prepare('SELECT * FROM pets ORDER BY name COLLATE NOCASE').all();
    if (!pets.length) {
      const sheet = wb.addWorksheet('Empty');
      sheet.addRow(['No pets yet']);
    }

    const used = new Set();
    for (const pet of pets) {
      let sname = safeSheetName(pet.name);
      let n = 1;
      while (used.has(sname.toLowerCase())) {
        const suffix = ` (${++n})`;
        sname = safeSheetName(pet.name).slice(0, 31 - suffix.length) + suffix;
      }
      used.add(sname.toLowerCase());
      const sheet = wb.addWorksheet(sname);

      sheet.columns = [
        { header: 'Date', key: 'date', width: 12 },
        { header: 'Type', key: 'type', width: 18 },
        { header: 'Product/Vaccine', key: 'product', width: 22 },
        { header: 'Identifier', key: 'identifier', width: 18 },
        { header: 'Next Due', key: 'next_due', width: 12 },
        { header: 'Notes', key: 'notes', width: 40 },
        { header: 'Weight (kg)', key: 'weight', width: 12 },
        { header: 'Temp (F)', key: 'temp', width: 10 },
        { header: 'Vitals Source', key: 'source', width: 16 },
        { header: 'Photos (filenames)', key: 'photos', width: 40 },
      ];
      sheet.getRow(1).font = { bold: true };

      const { records, standaloneVitals } = gatherPet(pet);

      const rows = [];
      for (const r of records) {
        rows.push({
          sortKey: r.date,
          date: r.date,
          type: r.type,
          product: r.details ? r.details.product_name || '' : '',
          identifier: r.details ? r.details.identifier || '' : '',
          next_due: r.details ? r.details.next_due_date || '' : '',
          notes: r.notes || '',
          weight: r.linked_vitals ? r.linked_vitals.weight_kg : '',
          temp: r.linked_vitals ? r.linked_vitals.temperature_f : '',
          source: r.linked_vitals ? 'visit' : '',
          photos: r.photos.map((p) => path.basename(p.file_path)).join(', '),
        });
      }
      for (const v of standaloneVitals) {
        rows.push({
          sortKey: v.measured_at,
          date: v.measured_at,
          type: 'Vitals (manual)',
          product: '',
          identifier: '',
          next_due: '',
          notes: v.notes || '',
          weight: v.weight_kg !== null && v.weight_kg !== undefined ? v.weight_kg : '',
          temp: v.temperature_f !== null && v.temperature_f !== undefined ? v.temperature_f : '',
          source: 'manual',
          photos: '',
        });
      }
      rows.sort((a, b) => String(a.sortKey).localeCompare(String(b.sortKey)));
      for (const row of rows) sheet.addRow(row);
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="pawlog-${new Date().toISOString().slice(0, 10)}.xlsx"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[export/excel]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Export failed' });
  }
});

router.get('/json', (req, res) => {
  try {
    const pets = db.prepare('SELECT * FROM pets ORDER BY name COLLATE NOCASE').all();
    const out = {
      exported_at: new Date().toISOString(),
      pets: [],
    };
    for (const pet of pets) {
      const photos = db
        .prepare('SELECT file_path, uploaded_at, is_current FROM pet_photos WHERE pet_id = ? ORDER BY uploaded_at')
        .all(pet.id);
      const records = db
        .prepare('SELECT * FROM records WHERE pet_id = ? ORDER BY date ASC, id ASC')
        .all(pet.id);
      const recordEntries = records.map((r) => {
        const details = db
          .prepare('SELECT product_name, identifier, next_due_date FROM record_details WHERE record_id = ?')
          .get(r.id) || null;
        const rphotos = db
          .prepare('SELECT file_path, uploaded_at FROM record_photos WHERE record_id = ? ORDER BY uploaded_at')
          .all(r.id);
        const linkedVitals = db
          .prepare('SELECT weight_kg, temperature_f FROM vitals WHERE source_record_id = ? LIMIT 1')
          .get(r.id) || null;
        return {
          id: r.id,
          date: r.date,
          type: r.type,
          notes: r.notes,
          details,
          photos: rphotos,
          vitals: linkedVitals,
        };
      });
      const vitals = db
        .prepare(
          'SELECT measured_at, weight_kg, temperature_f, source_record_id, notes FROM vitals WHERE pet_id = ? ORDER BY measured_at'
        )
        .all(pet.id);

      out.pets.push({
        id: pet.id,
        name: pet.name,
        species: pet.species,
        dob: pet.dob,
        created_at: pet.created_at,
        photos,
        records: recordEntries,
        vitals,
      });
    }
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="pawlog-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(out, null, 2));
  } catch (err) {
    console.error('[export/json]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Export failed' });
  }
});

module.exports = router;
