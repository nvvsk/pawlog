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

function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Not authenticated' });
  return res.redirect('/login');
}

module.exports = { hasUser, createUser, verifyLogin, requireAuth };
