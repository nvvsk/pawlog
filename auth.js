const bcrypt = require('bcrypt');
const db = require('./db');

const BCRYPT_ROUNDS = 12;

function hasUser() {
  const row = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  return row.n > 0;
}

function getUser(username) {
  return db.prepare('SELECT * FROM users WHERE username = ?').get(username);
}

async function createUser(username, password) {
  if (hasUser()) throw new Error('User already exists');
  if (!username || !password) throw new Error('Username and password required');
  if (password.length < 8) throw new Error('Password must be at least 8 characters');
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(username, hash);
}

async function verifyLogin(username, password) {
  const user = getUser(username);
  if (!user) {
    await bcrypt.hash(password, BCRYPT_ROUNDS);
    return null;
  }
  const ok = await bcrypt.compare(password, user.password_hash);
  return ok ? { id: user.id, username: user.username } : null;
}

function validatePassword(pw) {
  if (!pw || typeof pw !== 'string') throw new Error('Password required');
  if (pw.length < 8) throw new Error('Password must be at least 8 characters');
}

async function changePassword(username, currentPassword, newPassword) {
  const user = getUser(username);
  if (!user) throw new Error('User not found');
  const ok = await bcrypt.compare(currentPassword || '', user.password_hash);
  if (!ok) throw new Error('Current password is incorrect');
  validatePassword(newPassword);
  if (currentPassword === newPassword) throw new Error('New password must differ from current');
  const hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
}

// Server-side / CLI reset: skips the current-password check. Never expose
// via an HTTP endpoint — only call from a local script with FS access.
async function resetPasswordUnchecked(username, newPassword) {
  const user = getUser(username);
  if (!user) throw new Error('User not found: ' + username);
  validatePassword(newPassword);
  const hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
}

function listUsernames() {
  return db.prepare('SELECT username FROM users ORDER BY id').all().map((r) => r.username);
}

function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Not authenticated' });
  return res.redirect('/login');
}

module.exports = {
  hasUser,
  createUser,
  verifyLogin,
  requireAuth,
  changePassword,
  resetPasswordUnchecked,
  listUsernames,
};
