// The Collection: AI label reading.
// A connected device sends one to three photos of a bottle. The Worker asks Claude to read
// the label and returns the details for the add form, which the person checks before saving.
// Keys: a cellar account can save its own Anthropic API key in Settings. It is kept in the
// database for that account and is never sent back to any device (only its last four characters).
// Without one, the ANTHROPIC_API_KEY secret set in the Cloudflare dashboard is used, if there is one.

import Anthropic from '@anthropic-ai/sdk';

export const MODEL = 'claude-opus-5-6';
const MAX_PHOTOS = 3;
const MAX_PHOTO_CHARS = 4 * 1024 * 1024; // matches the sync service's photo limit
export const DEFAULT_DAILY_LIMIT = 100;   // AI requests (labels and pairings) per cellar account per day on the shared key (LABEL_DAILY_LIMIT to change)

export const WINE_STYLES = ['Red', 'White', 'Rosé', 'Sparkling', 'Dessert & fortified'];
export const WINE_SIZES = ['750 ml', '375 ml', '500 ml', '1.5 L magnum', '3 L double magnum'];
export const SPIRIT_TYPES = ['Cognac', 'Brandy', 'Whisky', 'Port', 'Rum', 'Other'];
export const SPIRIT_SIZES = ['700 ml', '750 ml', '1 L', '1.5 L'];

const str = { type: 'string' };
const orNull = t => ({ anyOf: [{ type: t }, { type: 'null' }] });
const oneOf = list => ({ anyOf: [{ type: 'string', enum: list }, { type: 'null' }] });
const obj = props => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });

const COMMON = {
  is_label: { type: 'boolean', description: 'False if the photo does not show a wine or spirit label at all.' },
  kind: { type: 'string', enum: ['wine', 'spirit'], description: 'Whether the bottle is a wine (including port and sherry) or a spirit.' },
  confidence: { type: 'string', enum: ['high', 'medium', 'low'], description: 'How sure you are of the details overall.' },
  check: { ...str, description: 'One short sentence naming anything the person should check, such as a vintage that is hard to read. Empty if nothing.' },
};

const SCHEMAS = {
  wine: obj({
    ...COMMON,
    producer: orNull('string'),
    name: { ...orNull('string'), description: 'The wine name or cuvée, without the producer. Use the grape or style if there is no other name.' },
    vintage: { ...orNull('integer'), description: 'Year on the label, or null for non-vintage or unreadable.' },
    style: oneOf(WINE_STYLES),
    grapes: { ...orNull('string'), description: 'Comma-separated, main grape first. From the label, or the usual blend for this wine if well known.' },
    region: orNull('string'),
    country: orNull('string'),
    size: oneOf(WINE_SIZES),
    drink_from: { ...orNull('integer'), description: 'Suggested first year to drink it.' },
    drink_by: { ...orNull('integer'), description: 'Suggested last year to drink it.' },
    website: { ...orNull('string'), description: 'The producer\'s website if printed on the label or you are certain of it, else null.' },
  }),
  spirit: obj({
    ...COMMON,
    house: { ...orNull('string'), description: 'The house, distillery or brand.' },
    name: { ...orNull('string'), description: 'The expression or product name, without the house.' },
    type: oneOf(SPIRIT_TYPES),
    age: { ...orNull('string'), description: 'Age statement or grade, e.g. "XO", "VSOP" or "18 years".' },
    abv: { ...orNull('number'), description: 'Alcohol by volume, in percent.' },
    cask: orNull('string'),
    bottled: { ...orNull('integer'), description: 'Year bottled, if shown.' },
    region: orNull('string'),
    country: orNull('string'),
    size: oneOf(SPIRIT_SIZES),
  }),
};

const SYSTEM = `You read wine and spirit labels from photos for a private cellar book kept by a collector in South Africa.
Fill in only what the label shows or what is well established for this exact bottle. Leave a field null rather than guess.
Use the spelling on the label for names. Write regions and countries in English (for example "Stellenbosch", "South Africa", "Bordeaux", "France").
For wine, suggest a realistic drinking window for this wine and vintage, counting from the current year when it is already ready.
The photos may show the front label, the back label or the case of the same bottle. Combine them: the back label often names the grapes,
region, alcohol and producer details that the front leaves out. Where photos disagree, prefer the clearer one.`;

const sniff = b64 => b64.startsWith('/9j/') ? 'image/jpeg' : b64.startsWith('iVBOR') ? 'image/png' : b64.startsWith('R0lGOD') ? 'image/gif' : b64.startsWith('UklGR') ? 'image/webp' : null;

export const ownKey = async (env, account) =>
  (await env.DB.prepare('SELECT api_key FROM account_keys WHERE account = ?').bind(account).first())?.api_key || null;

export async function labelKeyGet(env, me, { json }) {
  const row = await env.DB.prepare('SELECT hint, updated FROM account_keys WHERE account = ?').bind(me.account).first();
  return json({ own: !!row, hint: row?.hint || null, updated: row?.updated || null, server: !!env.ANTHROPIC_API_KEY });
}

export async function labelKeyPut(request, env, me, { body, json, HttpError }) {
  const b = await body(request, 10000);
  const key = String(b.key || '').trim();
  if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key)) throw new HttpError(400, 'That doesn\u2019t look like an Anthropic API key. It starts with sk-ant-.');
  // Check the key works before saving it. Looking up the model is free.
  try { await new Anthropic({ apiKey: key, maxRetries: 1, timeout: 20_000 }).models.retrieve(MODEL); }
  catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new HttpError(400, 'Anthropic did not accept that key. Check it was copied in full.');
    if (e instanceof Anthropic.APIError) { console.error('Key check', e.status, e.message); throw new HttpError(502, 'The key could not be checked just now. Try again in a minute.'); }
    throw e;
  }
  const hint = key.slice(-4), t = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO account_keys (account, api_key, hint, updated) VALUES (?, ?, ?, ?)
    ON CONFLICT (account) DO UPDATE SET api_key = excluded.api_key, hint = excluded.hint, updated = excluded.updated`).bind(me.account, key, hint, t).run();
  return json({ own: true, hint, updated: t, server: !!env.ANTHROPIC_API_KEY });
}

export async function labelKeyDelete(env, me, { json }) {
  await env.DB.prepare('DELETE FROM account_keys WHERE account = ?').bind(me.account).run();
  return json({ own: false, hint: null, updated: null, server: !!env.ANTHROPIC_API_KEY });
}

export async function readLabel(request, env, me, { body, json, HttpError }) {
  const own = await ownKey(env, me.account);
  const apiKey = own || env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new HttpError(503, 'Label reading needs an Anthropic API key. Add one in Settings.');
  const b = await body(request, MAX_PHOTOS * MAX_PHOTO_CHARS + 10000);
  const kind = b.kind === 'spirit' ? 'spirit' : 'wine';
  const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, MAX_PHOTOS);
  if (!photos.length) throw new HttpError(400, 'Add a photo of the label first.');
  const images = photos.map(p => {
    const m = typeof p === 'string' && p.length <= MAX_PHOTO_CHARS && p.match(/^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/=]+)$/);
    const media = m && sniff(m[1]);
    if (!media) throw new HttpError(400, 'That photo could not be read. Try a JPEG or PNG.');
    return { type: 'image', source: { type: 'base64', media_type: media, data: m[1] } };
  });

  // The daily limit protects the shared server key; a person's own key is theirs to spend
  if (!own) await useAllowance(env, me.account, +env.LABEL_DAILY_LIMIT || DEFAULT_DAILY_LIMIT, HttpError);

  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 });
  let res;
  try {
    res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMAS[kind] } },
      system: SYSTEM,
      messages: [{ role: 'user', content: [...images, { type: 'text', text: `Read this ${kind} label${images.length > 1 ? ` from these ${images.length} photos of the same bottle` : ''}. The current year is ${new Date().getUTCFullYear()}.` }] }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new HttpError(502, own ? 'Anthropic no longer accepts the key saved in Settings. Add a new one there.' : 'The Anthropic API key on the server was not accepted. Check the ANTHROPIC_API_KEY secret.');
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'Label reading is busy. Wait a minute and try again.');
    if (e instanceof Anthropic.BadRequestError && /credit|billing/i.test(e.message)) throw new HttpError(402, own ? 'Your Anthropic account has run out of credit. Add some at console.anthropic.com.' : 'The Anthropic account has run out of credit.');
    if (e instanceof Anthropic.APIError) { console.error('Anthropic error', e.status, e.message); throw new HttpError(502, 'The label could not be read just now. Try again, or type the details in.'); }
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new HttpError(422, 'The label could not be read. Type the details in instead.');
  const out = answer(res);
  if (!out) throw new HttpError(502, 'The label could not be read just now. Try again, or type the details in.');
  return json({ kind, result: out });
}

// The JSON in a finished reply, or null. Any stop other than end_turn (cut short, or the schema could not
// be met) can leave partial JSON behind, so it is not read.
export function answer(res) {
  if (res.stop_reason !== 'end_turn') { console.error('Claude stopped early:', res.stop_reason); return null; }
  try { return JSON.parse(res.content.filter(c => c.type === 'text').at(-1).text); } catch { return null; }
}

// One row per account per day, so a lost phone or a bug can't run up a large bill.
// Label reads and food pairings share the same daily allowance on the shared key.
export async function useAllowance(env, account, limit, HttpError) {
  const day = new Date().toISOString().slice(0, 10);
  const row = await env.DB.prepare(
    `INSERT INTO label_reads (account, day, n) VALUES (?, ?, 1)
     ON CONFLICT (account, day) DO UPDATE SET n = n + 1 RETURNING n`
  ).bind(account, day).first();
  if (row && row.n > limit) throw new HttpError(429, `That is ${limit} AI requests today (labels and pairings), the daily limit. It resets at midnight (UTC).`);
}
