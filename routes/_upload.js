const path = require('path');
const fs = require('fs');
const multer = require('multer');

function makeUploader(subdir) {
  const dest = path.join(__dirname, '..', 'uploads', subdir);
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, dest),
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
      const stamp = Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      cb(null, `${stamp}-${safe}`);
    },
  });
  return multer({
    storage,
    limits: { fileSize: 15 * 1024 * 1024, files: 12 },
    fileFilter: (_req, file, cb) => {
      if (/^image\/(jpe?g|png|gif|webp|heic|heif)$/i.test(file.mimetype)) cb(null, true);
      else cb(new Error('Only image uploads are allowed'));
    },
  });
}

function relPath(file) {
  // Store as relative path from project root, forward slashes
  return path.posix.join('uploads', path.basename(path.dirname(file.path)), file.filename);
}

function deleteFileSafe(relativePath) {
  if (!relativePath) return;
  const full = path.join(__dirname, '..', relativePath);
  try {
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch (e) {
    console.warn('[upload] failed to delete', full, e.message);
  }
}

module.exports = { makeUploader, relPath, deleteFileSafe };
