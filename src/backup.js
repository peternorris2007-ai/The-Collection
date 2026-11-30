// The Collection: nightly online back-ups.
// A Cloudflare cron trigger (see "triggers" in wrangler.jsonc) runs backupAll() every night. For each
// cellar account whose data changed since the last back-up, it writes a copy to the R2 bucket bound
// as BACKUPS. Nothing here runs if that bucket is not connected.
//
// Layout in the bucket, per account:
//   <account>/days/YYYY-MM-DD.json  every record (wines, spirits, racks, cellars, boxes, the name),
//                                   with photos referred to by their hash ("ph:<hash>"), as the app syncs them
//   <account>/photos/<hash>         each photo, written once (photos never change: the name is their hash)
// Kept: the latest 30 back-ups, plus the first back-up of each month for 24 months.
//
// A connected device can list the back-ups (GET /api/backups), make one now (POST /api/backups),
// and download one to restore it (GET /api/backups/YYYY-MM-DD). Photos in a back-up that are no
// longer in the database are served from the bucket by GET /api/photos/<hash>.

const KEEP_RECENT = 30;
const KEEP_MONTHS = 24;
const PHOTOS_PER_RUN = 40; // photos copied per account per run; the rest follow on later nights

export const BACKUP_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS backup_state (account TEXT PRIMARY KEY, seq INTEGER NOT NULL, made TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS photo_backups (account TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (account, hash))`,
];

const day = d => d.toISOString().slice(0, 10);

// Run by the nightly cron: back up every account that changed
export async function backupAll(env) {
  if (!env.BACKUPS) { console.log('Back-ups skipped: no BACKUPS bucket is connected.'); return []; }
  const res = await env.DB.prepare('SELECT id FROM accounts').all();
  const done = [];
  for (const { id } of res.results || []) {
    try { done.push({ account: id, ...(await backupAccount(env, id)) }); }
    catch (e) { console.error('Back-up failed for an account', e); }
  }
  console.log('Back-ups:', JSON.stringify(done.map(d => ({ made: d.made, skipped: d.skipped, photos: d.photosCopied }))));
  return done;
}

export async function backupAccount(env, account, { force = false } = {}) {
  const DB = env.DB, R2 = env.BACKUPS;
  const acc = await DB.prepare('SELECT seq FROM accounts WHERE id = ?').bind(account).first();
  if (!acc) return { skipped: 'no account' };
  const last = await DB.prepare('SELECT seq, made FROM backup_state WHERE account = ?').bind(account).first();

  // Photos first, a batch at a time, so a back-up never points at a photo that is not yet in the bucket for long
  const photosCopied = await copyPhotos(env, account);

  if (!force && last && last.seq === acc.seq) return { skipped: 'unchanged', made: last.made, photosCopied };

  // Build the file from the stored JSON as it is, without parsing every record
  const rows = (await DB.prepare('SELECT kind, id, data FROM docs WHERE account = ? AND data IS NOT NULL ORDER BY kind, id').bind(account).all()).results || [];
  const made = new Date();
  const parts = rows.map(r => `{"kind":${JSON.stringify(r.kind)},"id":${JSON.stringify(r.id)},"data":${r.data}}`);
  const counts = await DB.prepare(
    `SELECT SUM(kind = 'wine') AS wines, SUM(kind = 'spirit') AS spirits,
            COALESCE(SUM(CASE WHEN kind IN ('wine','spirit') THEN json_extract(data, '$.qty') END), 0) AS bottles
     FROM docs WHERE account = ? AND data IS NOT NULL`).bind(account).first();
  const meta = { wines: String(counts.wines || 0), spirits: String(counts.spirits || 0), bottles: String(counts.bottles || 0), made: made.toISOString() };
  const body = `{"app":"the-collection","type":"online-backup","v":1,"made":${JSON.stringify(meta.made)},"seq":${acc.seq},"docs":[${parts.join(',')}]}`;
  await R2.put(`${account}/days/${day(made)}.json`, body, { httpMetadata: { contentType: 'application/json' }, customMetadata: meta });
  await DB.prepare('INSERT INTO backup_state (account, seq, made) VALUES (?, ?, ?) ON CONFLICT (account) DO UPDATE SET seq = excluded.seq, made = excluded.made')
    .bind(account, acc.seq, meta.made).run();
  await prune(R2, account);
  return { made: meta.made, records: rows.length, bottles: +meta.bottles, photosCopied };
}

async function copyPhotos(env, account) {
  const res = await env.DB.prepare(
    `SELECT p.hash FROM photos p LEFT JOIN photo_backups b ON b.account = p.account AND b.hash = p.hash
     WHERE p.account = ? AND b.hash IS NULL LIMIT ?`).bind(account, PHOTOS_PER_RUN).all();
  let n = 0;
  for (const { hash } of res.results || []) {
    const row = await env.DB.prepare('SELECT data FROM photos WHERE account = ? AND hash = ?').bind(account, hash).first();
    if (!row) continue;
    await env.BACKUPS.put(`${account}/photos/${hash}`, row.data, { httpMetadata: { contentType: 'text/plain' } });
    await env.DB.prepare('INSERT OR IGNORE INTO photo_backups (account, hash) VALUES (?, ?)').bind(account, hash).run();
    n++;
  }
  return n;
}

async function listDays(R2, account) {
  const out = [];
  let cursor;
  do {
    const page = await R2.list({ prefix: `${account}/days/`, cursor, include: ['customMetadata'] });
    out.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out.map(o => ({ key: o.key, date: o.key.slice(-15, -5), size: o.size, meta: o.customMetadata || {} }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

// Keep the latest KEEP_RECENT back-ups, and the first one of each month for KEEP_MONTHS months
async function prune(R2, account) {
  const all = await listDays(R2, account); // newest first
  const keep = new Set(all.slice(0, KEEP_RECENT).map(d => d.key));
  const months = new Map();
  for (const d of [...all].reverse()) { const m = d.date.slice(0, 7); if (!months.has(m)) months.set(m, d.key); }
  [...months.keys()].sort().reverse().slice(0, KEEP_MONTHS).forEach(m => keep.add(months.get(m)));
  const gone = all.filter(d => !keep.has(d.key)).map(d => d.key);
  if (gone.length) await R2.delete(gone);
}

// ---- For a connected device ----

export async function backupsList(env, me, { json }) {
  if (!env.BACKUPS) return json({ enabled: false, backups: [] });
  const list = await listDays(env.BACKUPS, me.account);
  const waiting = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM photos p LEFT JOIN photo_backups b ON b.account = p.account AND b.hash = p.hash
     WHERE p.account = ? AND b.hash IS NULL`).bind(me.account).first();
  return json({
    enabled: true,
    photosWaiting: waiting ? waiting.n : 0,
    backups: list.map(d => ({ date: d.date, made: d.meta.made || null, wines: +d.meta.wines || 0, spirits: +d.meta.spirits || 0, bottles: +d.meta.bottles || 0, size: d.size })),
  });
}

export async function backupNow(env, me, { json, HttpError }) {
  if (!env.BACKUPS) throw new HttpError(503, 'Online back-ups are not set up on the server yet.');
  const r = await backupAccount(env, me.account, { force: true });
  return json({ ok: true, ...r });
}

export async function backupGet(env, me, date, { HttpError }) {
  if (!env.BACKUPS) throw new HttpError(503, 'Online back-ups are not set up on the server yet.');
  const obj = await env.BACKUPS.get(`${me.account}/days/${date}.json`);
  if (!obj) throw new HttpError(404, 'That back-up was not found.');
  return new Response(obj.body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

// A photo kept in the bucket, for when it is no longer in the database
export async function backupPhoto(env, account, hash) {
  if (!env.BACKUPS) return null;
  const obj = await env.BACKUPS.get(`${account}/photos/${hash}`);
  return obj ? obj.text() : null;
}
