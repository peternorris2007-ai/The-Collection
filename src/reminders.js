// The Collection: drink-soon reminders.
// An outside scheduler (Peter's n8n) calls GET /api/reminders with a reminder key and sends the
// result on, for example as an email. The key is made in the app under Settings, belongs to one
// cellar account, and only lets the caller read this list. Only its SHA-256 hash is stored.
//
// The list matches the app's own "Drink now" rules: wines past the end of their drinking window,
// and wines whose window ends this year or next year. The answer carries a ready-made email
// subject, plain text and HTML, plus the same list as data.

export const REMINDER_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS reminder_keys (account TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, hint TEXT, created TEXT NOT NULL)`,
];

const KEY_PREFIX = 'tcr_';
const MAX_EACH = 25;

// ---- Managing the key, from a connected device ----

export async function reminderKeyGet(env, me, { json }) {
  const row = await env.DB.prepare('SELECT hint, created FROM reminder_keys WHERE account = ?').bind(me.account).first();
  return json({ has: !!row, hint: row ? row.hint : '', created: row ? row.created : null });
}

export async function reminderKeyMake(env, me, { json, sha256, randomToken }) {
  const key = KEY_PREFIX + randomToken();
  const created = new Date().toISOString();
  await env.DB.prepare('INSERT INTO reminder_keys (account, key_hash, hint, created) VALUES (?, ?, ?, ?) ON CONFLICT (account) DO UPDATE SET key_hash = excluded.key_hash, hint = excluded.hint, created = excluded.created')
    .bind(me.account, await sha256(key), key.slice(-4), created).run();
  return json({ has: true, key, hint: key.slice(-4), created });
}

export async function reminderKeyDelete(env, me, { json }) {
  await env.DB.prepare('DELETE FROM reminder_keys WHERE account = ?').bind(me.account).run();
  return json({ has: false, hint: '', created: null });
}

// ---- The list, for n8n ----

export async function reminders(request, env, url, { json, sha256, HttpError }) {
  const h = request.headers.get('authorization') || '';
  const key = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!key.startsWith(KEY_PREFIX)) throw new HttpError(401, 'A reminder key is needed.');
  const row = await env.DB.prepare('SELECT account FROM reminder_keys WHERE key_hash = ?').bind(await sha256(key)).first();
  if (!row) throw new HttpError(401, 'That reminder key is not right, or it was replaced.');

  const docs = (await env.DB.prepare(`SELECT kind, data FROM docs WHERE account = ? AND data IS NOT NULL AND kind IN ('wine','cellar','brand')`).bind(row.account).all()).results || [];
  const year = +(url.searchParams.get('year') || new Date().getUTCFullYear());
  const list = drinkSoon(docs.map(d => ({ kind: d.kind, data: JSON.parse(d.data) })), year);
  return json({ ...list, ...email(list, url.origin) });
}

export function drinkSoon(docs, year) {
  const cellars = new Map(docs.filter(d => d.kind === 'cellar').map(d => [String(d.data.id), d.data.name]));
  const brand = (docs.find(d => d.kind === 'brand') || {}).data || {};
  const many = cellars.size > 1;
  const wines = docs.filter(d => d.kind === 'wine').map(d => d.data)
    .filter(w => w && (+w.qty || 0) > 0 && Number.isFinite(+w.to) && +w.to > 0);
  const item = w => ({
    id: w.id, producer: w.producer || '', name: w.name || '', vintage: w.vintage || 'NV', colour: w.colour || '',
    qty: +w.qty, from: +w.from || null, to: +w.to,
    cellar: many ? (cellars.get(String(w.cellar)) || '') : '', where: where(w.loc),
  });
  const pick = test => wines.filter(test).sort((a, b) => a.to - b.to || String(a.producer).localeCompare(String(b.producer))).map(item);
  const groups = [
    { key: 'past', title: 'Past their best', note: 'The end of their drinking window has gone by. Open them soon, or taste one and decide.', items: pick(w => +w.to < year) },
    { key: 'this-year', title: `Drink this year`, note: `Their window closes at the end of ${year}.`, items: pick(w => +w.to === year) },
    { key: 'next-year', title: `Drink by the end of ${year + 1}`, note: 'Worth planning a dinner around.', items: pick(w => +w.to === year + 1) },
  ].filter(g => g.items.length);
  const bottles = groups.reduce((a, g) => a + g.items.reduce((b, i) => b + i.qty, 0), 0);
  const wineCount = groups.reduce((a, g) => a + g.items.length, 0);
  return { cellarName: brand.name || 'The Collection', year, count: wineCount, bottles, groups };
}

function where(loc) {
  if (!loc) return '';
  if (loc.type === 'box') return `Box ${loc.box}`;
  if (loc.type === 'rack') return `Rack ${loc.rack}, row ${loc.row}, slot ${loc.slot}`;
  return '';
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

export function email(list, appUrl) {
  const { cellarName, count, bottles, groups } = list;
  const subject = count
    ? `${cellarName}: ${plural(bottles, 'bottle', 'bottles')} to drink soon`
    : `${cellarName}: nothing needs drinking soon`;
  const line = i => `${i.producer} ${i.name} ${i.vintage} (${i.qty}×), drink by ${i.to}. ${[i.cellar, i.where].filter(Boolean).join(', ')}`;
  const text = count
    ? [`From ${cellarName}, the wines to open soon:`, '',
      ...groups.flatMap(g => [g.title.toUpperCase(), ...g.items.slice(0, MAX_EACH).map(i => '• ' + line(i)), g.items.length > MAX_EACH ? `…and ${g.items.length - MAX_EACH} more` : '', '']),
      `Open the app: ${appUrl}`].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n')
    : `Nothing in ${cellarName} is near the end of its drinking window. Enjoy whatever you like.\n\nOpen the app: ${appUrl}`;

  const teal = '#0c2a2f', teal2 = '#1a4d54', gold = '#c9a45e', cream = '#F7F3EA', ink = '#20333a', mute = '#6b7b7f';
  const row = i => `<tr><td style="padding:10px 0;border-bottom:1px solid #e6dcc6">
      <div style="font:700 11px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:${gold}">${esc(i.producer)}</div>
      <div style="font:600 18px/1.3 Georgia,'Times New Roman',serif;color:${ink}">${esc(i.name)} ${esc(i.vintage)}</div>
      <div style="font:13px/1.5 Helvetica,Arial,sans-serif;color:${mute}">${esc([i.colour, i.cellar, i.where].filter(Boolean).join(' · '))}</div></td>
    <td style="padding:10px 0 10px 12px;border-bottom:1px solid #e6dcc6;text-align:right;white-space:nowrap;vertical-align:top;font:13px/1.5 Helvetica,Arial,sans-serif;color:${ink}">
      <b style="font-size:16px">×${i.qty}</b><br>by ${i.to}</td></tr>`;
  const group = g => `<h2 style="margin:26px 0 2px;font:600 22px/1.2 Georgia,'Times New Roman',serif;color:${teal}">${esc(g.title)}</h2>
    <p style="margin:0 0 6px;font:13px/1.5 Helvetica,Arial,sans-serif;color:${mute}">${esc(g.note)}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${g.items.slice(0, MAX_EACH).map(row).join('')}</table>
    ${g.items.length > MAX_EACH ? `<p style="font:13px Helvetica,Arial,sans-serif;color:${mute}">…and ${g.items.length - MAX_EACH} more in the app.</p>` : ''}`;
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:${cream}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${cream}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border:1px solid #e6dcc6;border-radius:14px;overflow:hidden">
<tr><td style="background:${teal};background:linear-gradient(135deg,${teal},${teal2});padding:22px 24px">
  <div style="font:700 11px/1.4 Helvetica,Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:${gold}">Drink soon</div>
  <div style="font:600 28px/1.2 Georgia,'Times New Roman',serif;color:${cream}">${esc(cellarName)}</div></td></tr>
<tr><td style="padding:6px 24px 24px">
  ${count
    ? `<p style="margin:18px 0 0;font:15px/1.6 Helvetica,Arial,sans-serif;color:${ink}">${plural(bottles, 'bottle', 'bottles')} from ${plural(count, 'wine', 'wines')} should be opened soon, the most urgent first.</p>${groups.map(group).join('')}`
    : `<p style="margin:18px 0 0;font:15px/1.6 Helvetica,Arial,sans-serif;color:${ink}">Nothing is near the end of its drinking window. Enjoy whatever you like.</p>`}
  <p style="margin:26px 0 0"><a href="${esc(appUrl)}" style="display:inline-block;background:${gold};color:${teal};text-decoration:none;font:700 14px Helvetica,Arial,sans-serif;padding:11px 20px;border-radius:999px">Open ${esc(cellarName)}</a></p>
</td></tr></table>
<p style="font:11px/1.5 Helvetica,Arial,sans-serif;color:${mute};margin:14px 0 0">Sent by ${esc(cellarName)}. Drinking windows come from each bottle's page in the app.</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}
