require('dotenv').config();
const fs = require('fs');
const path = require('path');
const https = require('https');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { ensureCerts } = require('./certs');
const auth = require('./auth');

const PORT = parseInt(process.env.PORT || '3000', 10);
const SESSION_SECRET = process.env.SESSION_SECRET || 'change_this_to_a_random_string';

for (const dir of ['uploads/pets', 'uploads/records']) {
  const p = path.join(__dirname, dir);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'default-src': ["'self'"],
        'img-src': ["'self'", 'data:', 'blob:'],
        'script-src': ["'self'"],
        'style-src': ["'self'", "'unsafe-inline'"],
        'connect-src': ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

app.use(
  session({
    name: 'pawlog.sid',
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: true,
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again later.' },
});

// --- Public pages ---
app.get('/login', (req, res) => {
  if (req.session && req.session.user) return res.redirect('/');
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/setup', (req, res) => {
  if (auth.hasUser()) return res.redirect('/login');
  res.sendFile(path.join(__dirname, 'public', 'setup.html'));
});

// --- Auth API ---
app.post('/api/setup', async (req, res) => {
  try {
    if (auth.hasUser()) return res.status(409).json({ error: 'Setup already complete' });
    const { username, password } = req.body || {};
    await auth.createUser((username || '').trim(), password || '');
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'Missing credentials' });
    const user = await auth.verifyLogin(username, password);
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    req.session.user = user;
    res.json({ ok: true, username: user.username });
  } catch (err) {
    res.status(500).json({ error: 'Login failed' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/auth/me', (req, res) => {
  if (req.session && req.session.user) return res.json({ username: req.session.user.username });
  res.status(401).json({ error: 'Not authenticated' });
});

// --- Auth wall for everything else ---
app.use((req, res, next) => {
  if (
    req.path === '/login' ||
    req.path === '/setup' ||
    req.path.startsWith('/api/auth/') ||
    req.path === '/api/setup' ||
    req.path === '/css/styles.css' ||
    req.path === '/js/login.js' ||
    req.path === '/js/setup.js' ||
    req.path === '/js/pwa.js' ||
    req.path === '/sw.js' ||
    req.path === '/manifest.webmanifest' ||
    req.path === '/favicon.ico' ||
    req.path.startsWith('/icons/')
  ) {
    return next();
  }
  return auth.requireAuth(req, res, next);
});

// --- Static assets (auth required) ---
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

// --- API routes ---
app.use('/api', require('./routes/pets'));
app.use('/api', require('./routes/records'));
app.use('/api', require('./routes/vitals'));
app.use('/api', require('./routes/photos'));
app.use('/api/export', require('./routes/export'));

// --- App routes (serve HTML shells) ---
app.get('/', (req, res) => res.redirect('/pets'));
app.get('/pets', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pets.html')));
app.get('/pet/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pet-detail.html')));
app.get('/export', (req, res) => res.sendFile(path.join(__dirname, 'public', 'export.html')));

// --- 404 & error handling ---
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.status(404).send('Not found');
});

app.use((err, req, res, _next) => {
  console.error('[error]', err);
  if (res.headersSent) return;
  if (req.path.startsWith('/api/')) return res.status(500).json({ error: err.message || 'Server error' });
  res.status(500).send('Server error');
});

// --- Boot ---
const creds = ensureCerts();
https.createServer({ key: creds.key, cert: creds.cert }, app).listen(PORT, () => {
  console.log(`[pawlog] listening on https://localhost:${PORT}`);
  if (!auth.hasUser()) {
    console.log(`[pawlog] First run: open https://localhost:${PORT}/setup to set your password`);
  }
});
