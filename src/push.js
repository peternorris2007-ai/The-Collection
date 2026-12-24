// The Collection: Web Push, sent by the Worker itself (no outside service).
// RFC 8030 (push), RFC 8291 (aes128gcm message encryption) and RFC 8292 (VAPID), with WebCrypto only.
//
// The VAPID key pair is made by the Worker the first time it is needed and kept in the database
// (table app_settings), so there is no secret to set up in the dashboard. Each device that turns
// reminders on stores its push subscription in push_subs.

export const PUSH_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS app_settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, account TEXT NOT NULL, device TEXT, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created TEXT NOT NULL, last_ok TEXT)`,
];

const te = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

// ---- VAPID keys, made once and kept in the database ----
let vapidCache = null;
export async function vapidKeys(env) {
  if (vapidCache) return vapidCache;
  let row = await env.DB.prepare(`SELECT v FROM app_settings WHERE k = 'vapid'`).first();
  if (!row) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
    await env.DB.prepare(`INSERT OR IGNORE INTO app_settings (k, v) VALUES ('vapid', ?)`).bind(JSON.stringify({ jwk, pub })).run();
    row = await env.DB.prepare(`SELECT v FROM app_settings WHERE k = 'vapid'`).first(); // another request may have won the race
  }
  const { jwk, pub } = JSON.parse(row.v);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  vapidCache = { key, pub };
  return vapidCache;
}

async function vapidHeader(env, endpoint, subject) {
  const { key, pub } = await vapidKeys(env);
  const aud = new URL(endpoint).origin;
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${pub}`;
}

// ---- RFC 8291 encryption ----
export async function encrypt(payload, p256dh, authSecret) {
  const uaPublic = unb64u(p256dh), auth = unb64u(authSecret);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));
  const prkKey = await hmac(auth, shared);
  const ikm = await hmac(prkKey, concat(te.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plain = concat(te.encode(payload), new Uint8Array([2])); // 2 = last (and only) record
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, plain));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

// Send one notification. Returns 'ok', 'gone' (the subscription is dead: remove it) or 'failed'.
export async function sendPush(env, sub, message, subject) {
  const body = await encrypt(JSON.stringify(message), sub.p256dh, sub.auth);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      authorization: await vapidHeader(env, sub.endpoint, subject),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(3 * 24 * 3600),
      urgency: 'normal',
    },
    body,
  });
  if (res.status === 404 || res.status === 410) return 'gone';
  if (!res.ok) { console.error('Push refused', res.status, (await res.text()).slice(0, 200)); return 'failed'; }
  return 'ok';
}

// Send to every device of one account that turned reminders on and is still connected
export async function pushToAccount(env, account, message) {
  const subject = (await env.DB.prepare(`SELECT v FROM app_settings WHERE k = 'origin'`).first())?.v || 'mailto:noreply@example.com';
  const subs = (await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE account = ?1 AND device IN (SELECT id FROM devices WHERE account = ?1)').bind(account).all()).results || [];
  const out = { ok: 0, gone: 0, failed: 0 };
  for (const s of subs) {
    let r = 'failed';
    try { r = await sendPush(env, s, message, subject); } catch (e) { console.error('Push error', e); }
    out[r]++;
    if (r === 'gone') await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run();
    if (r === 'ok') await env.DB.prepare('UPDATE push_subs SET last_ok = ? WHERE endpoint = ?').bind(new Date().toISOString(), s.endpoint).run();
  }
  return out;
}
