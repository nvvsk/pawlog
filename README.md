# Pawlog

Self-hosted pet health records — a small Node.js + SQLite app that runs over HTTPS on your own machine. One user, multiple pets, full history with photos, vitals, and reminders.

## Features

- Pets with name, species, DOB, and a current-photo + photo history
- Records: vet visits, vaccines, medications, grooming, other — with product/identifier, next-due date, notes, and multiple photos per record
- Vitals: weight + temperature over time, charted via the native Canvas API; entered standalone or attached to a record
- "Due Soon" view: anything coming up in the next 60 days
- Export everything to Excel (one sheet per pet) or full-fidelity JSON
- HTTPS only, self-signed cert auto-generated on first run
- Session login (single user), bcrypt-hashed password, login rate-limited

## Requirements

- Node.js 18+ (uses native `fetch` in the test path, and modern syntax throughout)
- npm

## Setup

```bash
cd pawlog
npm install
cp .env.example .env   # then edit SESSION_SECRET to a long random string
npm start
```

On first run, the app will:

1. Generate a self-signed TLS cert in `./certs/`
2. Create `./data/pethealth.db` and the `uploads/` directories
3. Print a setup URL to the console, e.g.:

   ```
   [pawlog] First run: open https://localhost:3000/setup to set your password
   ```

Open that URL in a browser, accept the self-signed certificate warning, and choose a username + password (min 8 chars). You'll be sent to the login page.

## Running

```bash
npm start         # production-ish: node server.js
npm run dev       # nodemon with auto-reload
```

The port can be set in `.env` (defaults to `3000`):

```
PORT=3000
SESSION_SECRET=change_this_to_a_random_string
```

## Accessing over the internet

Pawlog is designed to be self-hosted on a machine you control (a home server, a Raspberry Pi, etc.). It is **not** hardened for hostile public deployment — single user, self-signed cert, no MFA.

A safe pattern:

1. **Tailscale / WireGuard / VPN** (recommended): join your phone and laptop to the same private network and visit `https://<machine-hostname>:3000`. No port forwarding required.
2. **Reverse proxy on a domain**: run Pawlog behind nginx/Caddy with a real Let's Encrypt cert. Terminate TLS at the proxy and proxy_pass to `https://127.0.0.1:3000`. You can either keep Pawlog's self-signed cert (proxy → app stays on the loopback interface) or run Pawlog on HTTP behind the proxy by tweaking `server.js`.
3. **Direct port forwarding** (least safe): forward your router's port 443 → `<host>:3000`. Browsers will complain about the self-signed cert. Only do this if you understand the exposure; consider IP allow-listing or a firewall in front.

If you do expose Pawlog publicly:

- Change `SESSION_SECRET` to a long random string
- Pick a strong password
- Consider adding fail2ban or an upstream rate limiter
- Keep `node` and dependencies up to date (`npm audit`)

## Install on your phone (PWA)

Pawlog is a Progressive Web App — no Play Store, no APK. Once your phone can reach the server:

1. Open `https://<host>:<port>` in **Chrome on Android** (or Safari on iOS).
2. Accept the self-signed certificate warning (one time).
3. Sign in.
4. On Android: tap the menu (⋮) → **Install app** / **Add to Home Screen**. On iOS: tap Share → **Add to Home Screen**.
5. Launch from the new home-screen icon — it opens fullscreen, no browser chrome.

Caching strategy:
- Static assets (HTML, CSS, JS, icons) are cached for fast cold starts.
- User photos are cached on first view, so revisiting a pet is instant.
- All `/api/*` reads + writes go straight to the server — no stale data.
- If the server is unreachable, cached pages still open and show an offline message instead of failing blankly.

To bump the cached version after a UI change, edit `CACHE_VERSION` at the top of `public/sw.js`.

## Run as a managed service (PM2)

For "always on, auto-restart on crash, start on boot," use [PM2](https://pm2.keymetrics.io/).

```bash
# 1. Install PM2 globally (one time per machine)
npm install -g pm2

# 2. Start Pawlog under PM2 using the config in this repo
pm2 start ecosystem.config.js

# 3. Save the current process list so it survives reboots
pm2 save

# 4. Install the startup hook (runs once; prints a command to copy-paste with sudo)
pm2 startup
# → e.g. on macOS: launchd; on Linux: systemd
```

Useful commands:

```bash
pm2 status              # see all PM2-managed apps
pm2 logs pawlog         # tail logs (combined stdout/stderr)
pm2 restart pawlog      # manual restart
pm2 reload pawlog       # zero-downtime restart (graceful)
pm2 stop pawlog         # stop without removing
pm2 delete pawlog       # remove from PM2's list
pm2 monit               # real-time CPU/memory monitor
```

After editing code, restart via `pm2 restart pawlog`. The ecosystem file sets a 300 MB memory ceiling and a crash backoff (10 restarts max within 10 seconds, then PM2 gives up so you can investigate).

To stop running under PM2 entirely:

```bash
pm2 delete pawlog
pm2 save           # persist the empty list
pm2 unstartup      # remove the boot hook (prints another sudo command)
```

## Backups

Two things to back up:

- `./data/pethealth.db` — all records, vitals, account
- `./uploads/` — all photos

Stop the server (or use SQLite's online backup) and copy both directories somewhere safe. To verify, restore both into a fresh checkout and run `npm start`.

You can also use **Export → JSON** in the UI for a portable, human-readable backup of records (photos are referenced by path, not embedded).

## File structure

```
pawlog/
  server.js              — Express app, HTTPS, sessions
  auth.js                — bcrypt user mgmt + auth middleware
  db.js                  — better-sqlite3 init + schema
  certs.js               — self-signed cert generation
  routes/
    pets.js              — /api/pets
    records.js           — /api/records, /api/pets/:id/records, due-soon
    vitals.js            — /api/vitals, /api/pets/:id/vitals
    photos.js            — pet + record photo upload/delete
    export.js            — Excel + JSON export
    _upload.js           — shared multer config
  public/
    login.html setup.html pets.html pet-detail.html export.html
    css/styles.css
    js/app.js login.js setup.js pets.js records.js vitals.js charts.js pet-detail.js
  uploads/pets/          — pet photos
  uploads/records/       — record photos
  certs/                 — server.key / server.crt (auto-generated)
  data/pethealth.db      — SQLite database
```

## Resetting

To start completely over:

```bash
rm -rf data certs uploads
npm start
```

You'll be prompted to set a new password on next boot.

## Forgot your password?

There is no recovery flow (single-user, no email). To reset:

```bash
sqlite3 data/pethealth.db "DELETE FROM users;"
npm start   # console will print the /setup URL again
```

## Tech notes

- Frontend is vanilla JS, no build step, no frameworks
- Charts use the native Canvas API (no chart library)
- Photos are served as static files from `/uploads/` — relative paths are stored in SQLite
- Dates are stored as ISO strings (`YYYY-MM-DD` for date-only fields, full ISO for timestamps)
- All API responses are JSON; all multipart endpoints accept `multipart/form-data`

## License

MIT — do what you like.
