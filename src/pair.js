// The Collection: food pairing ("What's for dinner?").
// A connected device sends a dish and a short list of the bottles in the cellar. The Worker asks
// Claude which of those bottles suit the dish, and returns up to four picks with a reason for each.
// It uses the same key as label reading (the cellar's own key, else the ANTHROPIC_API_KEY secret)
// and the same daily allowance on the shared key.

import Anthropic from '@anthropic-ai/sdk';
import { MODEL, DEFAULT_DAILY_LIMIT, ownKey, useAllowance } from './label.js';

const MAX_BOTTLES = 1500;
const MAX_PICKS = 4;
const MAX_DISH = 200;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['is_food', 'tip', 'picks', 'missing'],
  properties: {
    is_food: { type: 'boolean', description: 'False if the request is not a dish, meal or food at all.' },
    tip: { type: 'string', description: 'One short sentence on what matters when choosing a wine for this dish.' },
    picks: {
      type: 'array',
      description: `Up to ${MAX_PICKS} bottles from the list, best first. Only use refs from the list.`,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ref', 'why'],
        properties: {
          ref: { type: 'string', description: 'The ref of the bottle, exactly as given in the list.' },
          why: { type: 'string', description: 'One sentence, under 25 words, on why it suits this dish. Mention readiness if relevant.' },
        },
      },
    },
    missing: { type: 'string', description: 'If nothing in the list suits the dish well, one short sentence naming the style to buy. Otherwise empty.' },
  },
};

const SYSTEM = `You are a sommelier helping a private collector in South Africa choose a bottle from their own cellar for a meal.
You are given the dish and a list of the bottles they own, one per line. Choose only from that list, and use each bottle's ref exactly.
Prefer bottles that are ready to drink now. Avoid bottles marked "not ready" unless nothing else suits, and say so in the reason.
Prefer bottles that are past their best or near the end of their window when they suit the dish equally well.
Know South African food: a braai is a barbecue over wood or coals; bobotie, potjiekos, sosaties, boerewors, bredie, Cape Malay curry and snoek are common dishes.
Spirits and fortified wines only suit dessert, cheese or after dinner. Write in plain British English, warmly and briefly.`;

const clean = (v, n = 80) => String(v ?? '').replace(/[\u0000-\u001f|]/g, ' ').trim().slice(0, n);

export async function pairFood(request, env, me, { body, json, HttpError }) {
  const own = await ownKey(env, me.account);
  const apiKey = own || env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new HttpError(503, 'Food pairing needs an Anthropic API key. Add one in Settings.');
  const b = await body(request, 600000);
  const dish = clean(b.dish, MAX_DISH);
  if (!dish) throw new HttpError(400, 'Type what you are eating first.');
  const bottles = (Array.isArray(b.bottles) ? b.bottles : []).slice(0, MAX_BOTTLES).filter(x => x && /^[ws]:[0-9]{1,20}$/.test(String(x.ref)));
  if (!bottles.length) throw new HttpError(400, 'There are no bottles in the cellar to choose from.');

  if (!own) await useAllowance(env, me.account, +env.LABEL_DAILY_LIMIT || DEFAULT_DAILY_LIMIT, HttpError);

  const year = new Date().getUTCFullYear();
  const lines = bottles.map(x => {
    const win = +x.from && +x.to ? (year < +x.from ? `not ready until ${+x.from}` : year > +x.to ? `past its best (window ended ${+x.to})` : `ready, drink by ${+x.to}`) : '';
    return [x.ref, clean(x.kind === 'spirit' ? 'Spirit, ' + x.style : x.style, 30), clean(x.producer), clean(x.name), x.vintage ? +x.vintage : '', clean(x.grapes, 100), clean(x.region), clean(x.country, 40), win, `${Math.max(0, +x.qty || 0)} left`, clean(x.cellar, 40)].filter(Boolean).join(' | ');
  });

  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 });
  let res;
  try {
    res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: `The current year is ${year}.\n\nThe dish: ${dish}\n\nThe bottles (ref | style | producer | name | vintage | grapes | region | country | drinking window | bottles left | cellar):\n${lines.join('\n')}` }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new HttpError(502, own ? 'Anthropic no longer accepts the key saved in Settings. Add a new one there.' : 'The Anthropic API key on the server was not accepted. Check the ANTHROPIC_API_KEY secret.');
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, 'Food pairing is busy. Wait a minute and try again.');
    if (e instanceof Anthropic.BadRequestError && /credit|billing/i.test(e.message)) throw new HttpError(402, own ? 'Your Anthropic account has run out of credit. Add some at console.anthropic.com.' : 'The Anthropic account has run out of credit.');
    if (e instanceof Anthropic.APIError) { console.error('Anthropic error', e.status, e.message); throw new HttpError(502, 'No suggestions just now. Try again in a minute.'); }
    throw e;
  }
  if (res.stop_reason === 'refusal') throw new HttpError(422, 'No suggestions for that one. Try describing the dish another way.');
  let out;
  try { out = JSON.parse(res.content.filter(c => c.type === 'text').map(c => c.text).join('')); }
  catch { throw new HttpError(502, 'No suggestions just now. Try again in a minute.'); }

  // Keep only bottles that were in the list, once each
  const known = new Set(bottles.map(x => String(x.ref))), seen = new Set();
  const picks = (Array.isArray(out.picks) ? out.picks : [])
    .filter(p => p && known.has(String(p.ref)) && !seen.has(String(p.ref)) && seen.add(String(p.ref)))
    .slice(0, MAX_PICKS).map(p => ({ ref: String(p.ref), why: clean(p.why, 300) }));
  return json({ dish, is_food: out.is_food !== false, tip: clean(out.tip, 300), picks, missing: clean(out.missing, 300) });
}
