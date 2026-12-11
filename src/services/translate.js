// Traduction automatique FR -> EN (et autres) pour le menu et les contenus.
// Par defaut : MyMemory (gratuit, sans cle). Configurable via .env :
//   TRANSLATE_PROVIDER = mymemory | deepl | libre | none
//   TRANSLATE_EMAIL    = adresse (MyMemory : releve la limite quotidienne)
//   DEEPL_API_KEY      = cle DeepL (si provider=deepl)
//   LIBRE_URL / LIBRE_API_KEY (si provider=libre)
// En cas d'echec ou de provider "none", on renvoie le texte d'origine :
// la traduction ne doit jamais bloquer l'enregistrement d'un plat.

const PROVIDER = (process.env.TRANSLATE_PROVIDER || 'mymemory').toLowerCase();
const EMAIL = process.env.TRANSLATE_EMAIL || '';

// Cache memoire simple : evite de retraduire le meme texte en boucle
const cache = new Map();
const key = (text, from, to) => `${from}|${to}|${text}`;

async function callMyMemory(text, from, to) {
  const u = new URL('https://api.mymemory.translated.net/get');
  u.searchParams.set('q', text);
  u.searchParams.set('langpair', `${from}|${to}`);
  if (EMAIL) u.searchParams.set('de', EMAIL);
  const r = await fetch(u, { headers: { 'User-Agent': 'wenam-menu' } });
  if (!r.ok) throw new Error(`mymemory ${r.status}`);
  const j = await r.json();
  const out = j?.responseData?.translatedText;
  if (!out || /MYMEMORY WARNING|INVALID/i.test(out)) throw new Error('mymemory empty');
  return out;
}

async function callDeepl(text, from, to) {
  const r = await fetch('https://api-free.deepl.com/v2/translate', {
    method: 'POST',
    headers: { Authorization: `DeepL-Auth-Key ${process.env.DEEPL_API_KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ text, source_lang: from.toUpperCase(), target_lang: to.toUpperCase() }),
  });
  if (!r.ok) throw new Error(`deepl ${r.status}`);
  const j = await r.json();
  const out = j?.translations?.[0]?.text;
  if (!out) throw new Error('deepl empty');
  return out;
}

async function callLibre(text, from, to) {
  const r = await fetch(`${process.env.LIBRE_URL.replace(/\/$/, '')}/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: text, source: from, target: to, format: 'text', api_key: process.env.LIBRE_API_KEY || undefined }),
  });
  if (!r.ok) throw new Error(`libre ${r.status}`);
  const j = await r.json();
  if (!j?.translatedText) throw new Error('libre empty');
  return j.translatedText;
}

/**
 * Traduit un texte. Renvoie toujours une chaine : le texte traduit,
 * ou le texte d'origine si la traduction echoue / est desactivee.
 */
async function translateText(text, from = 'fr', to = 'en') {
  const src = String(text || '').trim();
  if (!src || from === to || PROVIDER === 'none') return src;
  const k = key(src, from, to);
  if (cache.has(k)) return cache.get(k);
  try {
    let out;
    if (PROVIDER === 'deepl') out = await callDeepl(src, from, to);
    else if (PROVIDER === 'libre') out = await callLibre(src, from, to);
    else out = await callMyMemory(src, from, to);
    out = String(out || '').trim() || src;
    cache.set(k, out);
    return out;
  } catch (err) {
    // On n'echoue jamais : repli sur le texte d'origine
    if (process.env.NODE_ENV !== 'test') console.warn('[translate]', PROVIDER, err.message);
    return src;
  }
}

// Traduit une liste de textes (en serie, pour rester sous les limites gratuites)
async function translateMany(list, from = 'fr', to = 'en') {
  const out = [];
  for (const t of list) out.push(await translateText(t, from, to)); // eslint-disable-line no-await-in-loop
  return out;
}

module.exports = { translateText, translateMany, TRANSLATE_PROVIDER: PROVIDER };
