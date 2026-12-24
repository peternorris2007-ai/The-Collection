// The Collection: sync service.
// Runs on Cloudflare Workers with a D1 database. It keeps each person's devices in step
// and holds a copy of their cellar as a backup. The app itself is served from public/.
//
// Accounts and devices
//   A person joins with the INVITE_CODE secret (set in the Cloudflare dashboard). That creates
//   an account and a device token. Further devices join with a short code shown on a linked device.
//   Tokens are random and only their SHA-256 hash is stored.
//
// Data
//   docs:   one row per record (a wine, a spirit, a rack, a cellar, a box, the name), as JSON.
//           data is NULL for a deleted record. seq rises with every change, per account.
//   photos: label and table photos, stored once each, by the hash of their content.
//
// Label reading (src/label.js)
//   POST /api/label reads a label photo with Claude for a connected device. It uses the account's
//   own Anthropic key if one was saved in Settings (/api/label/key), else the ANTHROPIC_API_KEY
//   secret. Keys never leave the server.
//
// Food pairing (src/pair.js)
//   POST /api/pair suggests bottles from the person's own cellar for a dish, with the same key
//   and the same daily allowance as label reading. (It was /api/pair, which is also the
//   "add another device" code, so dinner suggestions never reached Claude.)
//
// Online back-ups (src/backup.js)
//   Every night the cron trigger copies each changed cellar to the R2 bucket bound as BACKUPS.
//   /api/backups lists them, makes one now, and returns one for restoring on a device.
//
// Drink-soon reminders (src/reminders.js, src/push.js)
//   A device can turn on a monthly phone notification (/api/reminders/push). On the 1st of each
//   month the cron trigger sends it, with Web Push, when there are wines to drink soon.

import { readLabel, labelKeyGet, labelKeyPut, labelKeyDelete } from './label.js';
import { pairFood } from './pair.js';
import { BACKUP_SCHEMA, backupAll, backupsList, backupNow, backupGet, backupPhoto } from './backup.js';
import { REMINDER_SCHEMA, monthlyReminders, pushStatus, pushOn, pushOff, pushTest } from './reminders.js';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
const PAIR_MINUTES = 10;
const PULL_LIMIT = 500;
const MAX_PUSH = 500;
const MAX_PHOTO = 4 * 1024 * 1024;
const MONTHLY_CRON = '0 6 1 * *'; // 1st of the month, 08:00 in South Africa
const KINDS = new Set(['wine', 'spirit', 'rack', 'cellar', 'box', 'brand']);

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, seq INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS devices (id TEXT PRIMARY KEY, account TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, name TEXT, created TEXT NOT NULL, last_seen TEXT)`,
  `CREATE TABLE IF NOT EXISTS pairs (code TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS docs (account TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT, seq INTEGER NOT NULL, updated TEXT NOT NULL, device TEXT, PRIMARY KEY (account, kind, id))`,
  `CREATE INDEX IF NOT EXISTS docs_seq ON docs (account, seq)`,
  `CREATE TABLE IF NOT EXISTS photos (account TEXT NOT NULL, hash TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (account, hash))`,
  `CREATE TABLE IF NOT EXISTS account_keys (account TEXT PRIMARY KEY, api_key TEXT NOT NULL, hint TEXT, updated TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS label_reads (account TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (account, day))`,
  ...BACKUP_SCHEMA,
  ...REMINDER_SCHEMA,
];
async function ensureSchema(env) { if (!schemaReady) { await env.DB.batch(SCHEMA.map(q => env.DB.prepare(q))); schemaReady = true; } }
let schemaReady = false;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      if (!env.DB) return json({ error: 'The sync database is not connected yet.' }, 503);
      await ensureSchema(env);
      return await route(request, env, url);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong on the server.' }, 500);
    }
  },

  // Cron triggers (schedules in wrangler.jsonc): nightly back-ups, and the monthly reminder
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    await ensureSchema(env);
    if (event.cron === MONTHLY_CRON) ctx.waitUntil(monthlyReminders(env));
    else ctx.waitUntil(backupAll(env));
  },
};

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const now = () => new Date().toISOString();

async function route(request, env, url) {
  const m = request.method;
  const p = url.pathname.replace(/\/+$/, '');
  if (m === 'GET' && p === '/api/status') return json({ ok: true, invites: !!env.INVITE_CODE, labels: !!env.ANTHROPIC_API_KEY });
  if (m === 'POST' && p === '/api/join') return join(request, env);

  const me = await auth(request, env);
  if (m === 'POST' && p === '/api/pair') return pair(env, me);
  if (m === 'POST' && p === '/api/sync') return sync(request, env, me);
  if (m === 'POST' && p === '/api/label') return readLabel(request, env, me, { body, json, HttpError });
  if (m === 'POST' && p === '/api/dinner') return pairFood(request, env, me, { body, json, HttpError });
  if (p === '/api/backups') {
    if (m === 'GET') return backupsList(env, me, { json });
    if (m === 'POST') return backupNow(env, me, { json, HttpError });
  }
  const bk = p.match(/^\/api\/backups\/(\d{4}-\d{2}-\d{2})$/);
  if (bk && m === 'GET') return backupGet(env, me, bk[1], { HttpError });
  if (p === '/api/reminders/push') {
    if (m === 'GET') return pushStatus(env, me, { json });
    if (m === 'PUT') return pushOn(request, env, me, url, { body, json, HttpError });
    if (m === 'DELETE') return pushOff(request, env, me, { body, json });
  }
  if (m === 'POST' && p === '/api/reminders/test') return pushTest(env, me, { json });
  if (p === '/api/label/key') {
    if (m === 'GET') return labelKeyGet(env, me, { json });
    if (m === 'PUT') return labelKeyPut(request, env, me, { body, json, HttpError });
    if (m === 'DELETE') return labelKeyDelete(env, me, { json });
  }
  if (m === 'POST' && p === '/api/photos/missing') return photosMissing(request, env, me);
  const ph = p.match(/^\/api\/photos\/([a-f0-9]{64})$/);
  if (ph && m === 'PUT') return photoPut(request, env, me, ph[1]);
  if (ph && m === 'GET') return photoGet(env, me, ph[1]);
  if (m === 'GET' && p === '/api/devices') return devices(env, me);
  const dv = p.match(/^\/api\/devices\/([a-z0-9]{8,40})$/);
  if (dv && m === 'DELETE') return deviceRemove(env, me, dv[1]);
  throw new HttpError(404, 'Not found');
}

async function body(request, max = 8 * 1024 * 1024) {
  const len = +request.headers.get('content-length') || 0;
  if (len > max) throw new HttpError(413, 'Too large');
  try { return await request.json(); } catch { throw new HttpError(400, 'Expected JSON'); }
}

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const randomId = (bytes = 12) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const randomToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomCode = () => { const r = crypto.getRandomValues(new Uint8Array(8)); return [...r].map(b => CODE_CHARS[b % CODE_CHARS.length]).join(''); };
const cleanName = n => String(n || 'Device').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Device';

// Compare secrets without leaking how much of them matched
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([sha256(String(a)), sha256(String(b))]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

async function auth(request, env) {
  const h = request.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) throw new HttpError(401, 'This device is not connected.');
  const row = await env.DB.prepare('SELECT id, account FROM devices WHERE token_hash = ?').bind(await sha256(token)).first();
  if (!row) throw new HttpError(401, 'This device has been disconnected.');
  return { device: row.id, account: row.account };
}

// Join with the invite code (new account) or with a code from a linked device (same account)
async function join(request, env) {
  const b = await body(request, 10000);
  const code = String(b.code || '').trim();
  if (!code) throw new HttpError(400, 'Enter a code.');
  const DB = env.DB;
  let account = null, created = false;

  const short = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (short.length === 8) {
    const row = await DB.prepare('DELETE FROM pairs WHERE code = ? AND expires > ? RETURNING account').bind(short, Date.now()).first();
    if (row) account = row.account;
  }
  if (!account) {
    if (!env.INVITE_CODE || !(await sameSecret(code, env.INVITE_CODE))) throw new HttpError(403, 'That code is not right, or it has expired.');
    account = randomId();
    created = true;
    await DB.prepare('INSERT INTO accounts (id, seq, created) VALUES (?, 0, ?)').bind(account, now()).run();
  }
  const token = randomToken(), device = randomId(8);
  await DB.prepare('INSERT INTO devices (id, account, token_hash, name, created, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(device, account, await sha256(token), cleanName(b.name), now(), now()).run();
  const has = await DB.prepare('SELECT 1 AS x FROM docs WHERE account = ? AND data IS NOT NULL LIMIT 1').bind(account).first();
  return json({ token, device, account, created, hasData: !!has });
}

async function pair(env, me) {
  const DB = env.DB;
  await DB.prepare('DELETE FROM pairs WHERE expires < ?').bind(Date.now()).run();
  const code = randomCode(), expires = Date.now() + PAIR_MINUTES * 60000;
  await DB.prepare('INSERT INTO pairs (code, account, expires) VALUES (?, ?, ?)').bind(code, me.account, expires).run();
  return json({ code, expires });
}

// Push this device's changes, then return everything changed since `since`
async function sync(request, env, me) {
  const b = await body(request);
  const since = Math.max(0, +b.since || 0);
  const changes = Array.isArray(b.changes) ? b.changes : [];
  if (changes.length > MAX_PUSH) throw new HttpError(413, 'Too many changes at once.');
  const rows = [];
  for (const c of changes) {
    if (!c || !KINDS.has(c.kind) || c.id === undefined || c.id === null) throw new HttpError(400, 'Bad change.');
    const id = String(c.id).slice(0, 64);
    rows.push({ k: c.kind, i: id, d: c.data === null || c.data === undefined ? null : JSON.stringify(c.data) });
  }
  const DB = env.DB, t = now();
  const stmts = [DB.prepare('UPDATE devices SET last_seen = ? WHERE id = ?').bind(t, me.device)];
  if (rows.length) {
    // Reserve a block of sequence numbers and write every row in one transaction
    stmts.push(DB.prepare('UPDATE accounts SET seq = seq + ? WHERE id = ?').bind(rows.length, me.account));
    stmts.push(DB.prepare(
      `INSERT INTO docs (account, kind, id, data, seq, updated, device)
       SELECT ?1, json_extract(j.value, '$.k'), json_extract(j.value, '$.i'), json_extract(j.value, '$.d'),
              (SELECT seq FROM accounts WHERE id = ?1) - ?2 + j.key + 1, ?3, ?4
       FROM json_each(?5) AS j WHERE true
       ON CONFLICT (account, kind, id) DO UPDATE SET data = excluded.data, seq = excluded.seq, updated = excluded.updated, device = excluded.device`
    ).bind(me.account, rows.length, t, me.device, JSON.stringify(rows)));
  }
  await DB.batch(stmts);

  const res = await DB.prepare('SELECT kind, id, data, seq FROM docs WHERE account = ? AND seq > ? ORDER BY seq LIMIT ?')
    .bind(me.account, since, PULL_LIMIT).all();
  const list = res.results || [];
  const out = list.map(r => ({ kind: r.kind, id: r.id, data: r.data === null ? null : JSON.parse(r.data), seq: r.seq }));
  return json({ changes: out, cursor: out.length ? out[out.length - 1].seq : since, more: out.length === PULL_LIMIT });
}

async function photosMissing(request, env, me) {
  const b = await body(request, 200000);
  const hashes = (Array.isArray(b.hashes) ? b.hashes : []).filter(h => /^[a-f0-9]{64}$/.test(h)).slice(0, 1000);
  if (!hashes.length) return json({ missing: [] });
  const res = await env.DB.prepare('SELECT hash FROM photos WHERE account = ? AND hash IN (SELECT value FROM json_each(?))')
    .bind(me.account, JSON.stringify(hashes)).all();
  const have = new Set((res.results || []).map(r => r.hash));
  return json({ missing: hashes.filter(h => !have.has(h)) });
}

async function photoPut(request, env, me, hash) {
  const text = await request.text();
  if (text.length > MAX_PHOTO) throw new HttpError(413, 'Photo too large.');
  if (!/^data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+$/.test(text)) throw new HttpError(400, 'Not a photo.');
  if (await sha256(text) !== hash) throw new HttpError(400, 'Photo does not match its hash.');
  await env.DB.prepare('INSERT OR IGNORE INTO photos (account, hash, data) VALUES (?, ?, ?)').bind(me.account, hash, text).run();
  return json({ ok: true });
}

async function photoGet(env, me, hash) {
  const row = await env.DB.prepare('SELECT data FROM photos WHERE account = ? AND hash = ?').bind(me.account, hash).first();
  const data = row ? row.data : await backupPhoto(env, me.account, hash);
  if (!data) throw new HttpError(404, 'Photo not found.');
  return new Response(data, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'private, max-age=31536000, immutable' } });
}

async function devices(env, me) {
  const res = await env.DB.prepare('SELECT id, name, created, last_seen FROM devices WHERE account = ? ORDER BY created').bind(me.account).all();
  return json({ devices: (res.results || []).map(d => ({ ...d, me: d.id === me.device })) });
}

async function deviceRemove(env, me, id) {
  // Its reminders stop with it
  await env.DB.batch([
    env.DB.prepare('DELETE FROM push_subs WHERE device = ? AND account = ?').bind(id, me.account),
    env.DB.prepare('DELETE FROM devices WHERE id = ? AND account = ?').bind(id, me.account),
  ]);
  return json({ ok: true });
}
