// The Collection: drink-soon reminders, inside the app.
// The app shows a "Drink soon" banner itself (public/index.html). This file adds the monthly phone
// notification: on the 1st of each month at 08:00 in South Africa (06:00 UTC, see wrangler.jsonc)
// the cron trigger sends each device that turned reminders on a notification listing the wines to
// drink soon. Nothing is sent when there is nothing to drink soon. Sending uses Web Push (src/push.js).
//
// The list follows the app's own "Drink now" rules: wines past the end of their drinking window,
// and wines whose window ends this year or next year.

import { PUSH_SCHEMA, vapidKeys, pushToAccount } from './push.js';

export const REMINDER_SCHEMA = PUSH_SCHEMA;

export function drinkSoon(docs, year) {
  const cellars = new Map(docs.filter(d => d.kind === 'cellar').map(d => [String(d.data.id), d.data.name]));
  const many = cellars.size > 1;
  const wines = docs.filter(d => d.kind === 'wine').map(d => d.data)
    .filter(w => w && (+w.qty || 0) > 0 && Number.isFinite(+w.to) && +w.to > 0 && +w.to <= year + 1)
    .sort((a, b) => a.to - b.to || String(a.producer).localeCompare(String(b.producer)));
  const items = wines.map(w => ({ id: w.id, label: `${w.producer || ''} ${w.name || ''} ${w.vintage || 'NV'}`.replace(/\s+/g, ' ').trim(), qty: +w.qty, to: +w.to, cellar: many ? (cellars.get(String(w.cellar)) || '') : '' }));
  return { year, count: items.length, bottles: items.reduce((a, i) => a + i.qty, 0), past: items.filter(i => i.to < year).length, items };
}

export function message(list, cellarName) {
  const { count, bottles, items } = list;
  const names = items.slice(0, 2).map(i => i.label).join(' and ');
  const more = count > 2 ? ` and ${count - 2} more` : '';
  return {
    title: `${cellarName}: drink soon`,
    body: `${bottles} ${bottles === 1 ? 'bottle' : 'bottles'} should be opened soon: ${names}${more}.`,
    url: '/#drink',
    tag: 'drink-soon',
  };
}

async function listFor(env, account) {
  const docs = (await env.DB.prepare(`SELECT kind, data FROM docs WHERE account = ? AND data IS NOT NULL AND kind IN ('wine','cellar','brand')`).bind(account).all()).results || [];
  const parsed = docs.map(d => ({ kind: d.kind, data: JSON.parse(d.data) }));
  const brand = (parsed.find(d => d.kind === 'brand') || {}).data || {};
  return { list: drinkSoon(parsed, new Date().getUTCFullYear()), name: brand.name || 'The Collection' };
}

// Run by the monthly cron
export async function monthlyReminders(env) {
  const accounts = (await env.DB.prepare('SELECT DISTINCT account FROM push_subs').all()).results || [];
  for (const { account } of accounts) {
    try {
      const { list, name } = await listFor(env, account);
      if (!list.count) continue;
      const r = await pushToAccount(env, account, message(list, name));
      console.log('Reminder sent', JSON.stringify(r));
    } catch (e) { console.error('Reminder failed for an account', e); }
  }
}

// ---- For a connected device ----

const validSub = s => s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000
  && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string' && s.keys.p256dh.length < 200 && s.keys.auth.length < 100;

export async function pushStatus(env, me, { json }) {
  const { pub } = await vapidKeys(env);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n, SUM(device = ?2) AS mine FROM push_subs WHERE account = ?1 AND device IN (SELECT id FROM devices WHERE account = ?1)').bind(me.account, me.device).first();
  return json({ key: pub, devices: n ? n.n : 0, on: !!(n && n.mine) });
}

export async function pushOn(request, env, me, url, { body, json, HttpError }) {
  const b = await body(request, 10000);
  const s = b.subscription;
  if (!validSub(s)) throw new HttpError(400, 'That notification subscription is not valid.');
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO app_settings (k, v) VALUES ('origin', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v`).bind(url.origin),
    env.DB.prepare(`INSERT INTO push_subs (endpoint, account, device, p256dh, auth, created) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (endpoint) DO UPDATE SET account = excluded.account, device = excluded.device, p256dh = excluded.p256dh, auth = excluded.auth`)
      .bind(s.endpoint, me.account, me.device, s.keys.p256dh, s.keys.auth, new Date().toISOString()),
  ]);
  return json({ ok: true });
}

export async function pushOff(request, env, me, { body, json }) {
  const b = await body(request, 10000);
  if (typeof b.endpoint === 'string') await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND account = ?').bind(b.endpoint, me.account).run();
  else await env.DB.prepare('DELETE FROM push_subs WHERE device = ?').bind(me.device).run();
  return json({ ok: true });
}

// "Send a test": the real list if there is one, otherwise a short note that reminders are on
export async function pushTest(env, me, { json }) {
  const { list, name } = await listFor(env, me.account);
  const msg = list.count ? message(list, name) : { title: name, body: 'Reminders are on. On the 1st of each month you will hear about any wines to drink soon.', url: '/#drink', tag: 'drink-soon' };
  const r = await pushToAccount(env, me.account, msg);
  return json({ ok: true, ...r });
}
