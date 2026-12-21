// Assistant conversationnel Wenam / MIAWEZON.
// Utilise un LLM compatible OpenAI (chat/completions) si une cle est configuree,
// sinon un repli FAQ bilingue. La config passe par le .env :
//   ASSISTANT_API_KEY   = cle (OpenAI, Groq, OpenRouter, Together, AI Gateway...)
//   ASSISTANT_BASE_URL  = racine de l'API (defaut https://api.openai.com/v1)
//   ASSISTANT_MODEL     = modele (defaut gpt-4o-mini)
const MenuItem = require('../models/MenuItem');
const TicketEvent = require('../models/TicketEvent');

const API_KEY = process.env.ASSISTANT_API_KEY || '';
const BASE_URL = (process.env.ASSISTANT_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const MODEL = process.env.ASSISTANT_MODEL || 'gpt-4o-mini';

// Infos fixes du restaurant (modifiables ici)
const RESTO = {
  name: 'Wênam',
  city: 'Rabat, Maroc',
  cuisine: 'cuisine béninoise / ouest-africaine',
  site: 'https://www.wenamfood.com',
  menuUrl: 'https://www.wenamfood.com/menu',
  eventUrl: 'https://www.wenamfood.com/miawezon',
};

// Construit le contexte (menu + evenement) injecte dans le prompt
async function buildContext(lang) {
  const en = lang === 'en';
  let menu = [];
  try {
    const items = await MenuItem.find({ isAvailable: true }).select('name nameEn description descriptionEn price category').lean();
    menu = items.map((i) => `- ${en && i.nameEn ? i.nameEn : i.name} (${i.price} MAD, ${i.category})`);
  } catch { /* base indisponible */ }
  // L'evenement MIAWEZON n'est injecte QUE s'il est rendu public via le dashboard
  // (champ `published`). Tant qu'il est prive, l'assistant n'en sait rien.
  let event = '';
  let eventPublished = false;
  try {
    const ev = await TicketEvent.findOne({ slug: 'miawezon' }).lean();
    if (ev && ev.published) {
      eventPublished = true;
      const d = ev.eventDate ? new Date(ev.eventDate).toLocaleDateString(en ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Casablanca' }) : '';
      const time = ev.eventTimeLabel?.[en ? 'en' : 'fr'] || ev.eventTimeLabel?.fr || '';
      event = `MIAWÉZON ${en ? 'event' : 'évènement'}: ${d} ${time}`.trim();
    }
  } catch { /* ignore */ }
  return { menu: menu.join('\n'), event, eventPublished };
}

// Lecture legere de l'etat public de l'evenement (pour le repli FAQ sans LLM)
async function eventIsPublished() {
  try {
    const ev = await TicketEvent.findOne({ slug: 'miawezon' }).select('published').lean();
    return !!(ev && ev.published);
  } catch { return false; }
}

function systemPrompt(lang, ctx) {
  const en = lang === 'en';
  const base = en
    ? `You are the friendly assistant of ${RESTO.name}, a ${RESTO.cuisine} restaurant in ${RESTO.city}. Answer briefly and warmly, in English, in plain text with no emoji. Use ONLY the information below; never invent prices or dishes. For anything you don't know, invite the guest to call or visit ${RESTO.site}. Full menu: ${RESTO.menuUrl}.`
    : `Tu es l'assistant chaleureux de ${RESTO.name}, un restaurant de ${RESTO.cuisine} à ${RESTO.city}. Réponds brièvement et chaleureusement, en français, en texte simple sans emoji. Utilise UNIQUEMENT les informations ci-dessous ; n'invente jamais de prix ni de plats. Pour ce que tu ignores, invite à appeler ou à visiter ${RESTO.site}. Menu complet : ${RESTO.menuUrl}.`;
  const resa = en
    ? `\n\nIf the guest wants to book a table and has given name, phone, date, time and number of people, end your reply with a line exactly like: RESERVATION: {"name":"...","phone":"...","date":"...","time":"...","people":N}. Otherwise ask for the missing detail.`
    : `\n\nSi la personne veut réserver une table et a donné nom, téléphone, date, heure et nombre de personnes, termine ta réponse par une ligne exactement comme : RESERVATION: {"name":"...","phone":"...","date":"...","time":"...","people":N}. Sinon, demande l'information manquante.`;
  // L'evenement MIAWEZON n'est evoque que lorsqu'il est public (dashboard).
  const eventRule = ctx.eventPublished
    ? (en
      ? `\n\nMIAWÉZON is our Beninese food & culture event. You may talk about it and share the tickets page: ${RESTO.eventUrl}.`
      : `\n\nMIAWÉZON est notre évènement gastronomique et culturel béninois. Tu peux en parler et donner le lien billets : ${RESTO.eventUrl}.`)
    : (en
      ? `\n\nIMPORTANT: the MIAWÉZON event is NOT public yet. Never mention MIAWÉZON or any detail about it (date, venue, tickets), even if asked. If someone asks, simply say you have no information to share about it for now, and steer the conversation back to the restaurant, the site and the menu.`
      : `\n\nIMPORTANT : l'évènement MIAWÉZON n'est PAS encore public. N'évoque jamais MIAWÉZON ni aucun détail le concernant (date, lieu, billets), même si on te le demande. Si on te pose la question, dis simplement que tu n'as pas encore d'informations à communiquer à ce sujet, et recentre sur le restaurant, le site et le menu.`);
  const data = `\n\n${en ? 'MENU' : 'MENU'}:\n${ctx.menu || (en ? '(menu unavailable)' : '(menu indisponible)')}\n${ctx.event ? `\n${ctx.event}` : ''}`;
  return base + resa + eventRule + data;
}

// Repli sans LLM : FAQ simple par mots-cles. `eventPublished` gate MIAWEZON.
function faqReply(message, lang, eventPublished = false) {
  const en = lang === 'en';
  const m = (message || '').toLowerCase();
  const has = (...k) => k.some((x) => m.includes(x));
  if (has('menu', 'carte', 'plat', 'dish')) return en ? `You can see our full menu here: ${RESTO.menuUrl}` : `Vous pouvez voir notre menu complet ici : ${RESTO.menuUrl}`;
  if (has('réserv', 'reserv', 'book', 'table')) return en ? 'With pleasure! Tell me your name, phone, date, time and number of people and I will note your reservation.' : 'Avec plaisir ! Donnez-moi votre nom, téléphone, date, heure et nombre de personnes et je note votre réservation.';
  if (has('miawezon', 'évène', 'event', 'évène', 'buffet')) {
    if (eventPublished) return en ? `MIAWÉZON is our Beninese food & culture event. Details and tickets: ${RESTO.eventUrl}` : `MIAWÉZON est notre évènement gastronomique et culturel béninois. Infos et billets : ${RESTO.eventUrl}`;
    return en ? `I have no information to share about that for now. In the meantime, I can help you with our menu or a reservation.` : `Je n'ai pas encore d'informations à communiquer à ce sujet pour le moment. En attendant, je peux vous renseigner sur notre menu ou une réservation.`;
  }
  if (has('horaire', 'ouvert', 'heure', 'open', 'hour')) return en ? 'Please check our opening hours on the website or call us.' : 'Consultez nos horaires sur le site ou appelez-nous.';
  if (has('où', 'adresse', 'where', 'address', 'lieu')) return en ? `We are in ${RESTO.city}.` : `Nous sommes à ${RESTO.city}.`;
  if (eventPublished) return en ? `Thanks for your message! For full details see ${RESTO.site} or ask me about the menu, reservations or the MIAWÉZON event.` : `Merci pour votre message ! Pour tout détail voyez ${RESTO.site}, ou posez-moi une question sur le menu, les réservations ou l'évènement MIAWÉZON.`;
  return en ? `Thanks for your message! For full details see ${RESTO.site} or ask me about our menu or a reservation.` : `Merci pour votre message ! Pour tout détail voyez ${RESTO.site}, ou posez-moi une question sur notre menu ou une réservation.`;
}

async function callLLM(messages, lang) {
  const ctx = await buildContext(lang);
  const body = {
    model: MODEL,
    messages: [{ role: 'system', content: systemPrompt(lang, ctx) }, ...messages],
    temperature: 0.4,
    // Budget large : certains modeles "thinking" (Gemini Flash, o-series...) consomment
    // une partie de ce budget en raisonnement interne avant de produire la reponse visible.
    max_tokens: Number(process.env.ASSISTANT_MAX_TOKENS) || 2048,
  };
  // Garde-fou : si le modele traine (throttling/429, Gemini retient parfois la
  // requete ~50s avant de repondre), on coupe au bout de 12s et on bascule sur
  // la reponse de secours au lieu de laisser le visiteur attendre.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(process.env.ASSISTANT_TIMEOUT_MS) || 12000);
  let r;
  try {
    r = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!r.ok) throw new Error(`llm ${r.status}`);
  const j = await r.json();
  const out = j?.choices?.[0]?.message?.content;
  if (!out) throw new Error('llm empty');
  return out;
}

// Extrait une eventuelle reservation de la reponse ; renvoie { text, reservation }
function extractReservation(text) {
  const m = text.match(/RESERVATION:\s*(\{[^\n]*\})/i);
  if (!m) return { text, reservation: null };
  let reservation = null;
  try { reservation = JSON.parse(m[1]); } catch { /* ignore */ }
  return { text: text.replace(m[0], '').trim(), reservation };
}

/**
 * Repond a une conversation. messages = [{role:'user'|'assistant', content}]
 * Renvoie { reply, reservation|null }.
 */
async function answer(messages, lang = 'fr') {
  const lg = lang === 'en' ? 'en' : 'fr';
  if (!API_KEY) {
    const published = await eventIsPublished();
    const last = [...messages].reverse().find((x) => x.role === 'user');
    return { reply: faqReply(last?.content, lg, published), reservation: null };
  }
  try {
    const raw = await callLLM(messages, lg);
    const { text, reservation } = extractReservation(raw);
    return { reply: text, reservation };
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') console.warn('[assistant]', err.message);
    const published = await eventIsPublished();
    const last = [...messages].reverse().find((x) => x.role === 'user');
    return { reply: faqReply(last?.content, lg, published), reservation: null };
  }
}

module.exports = { answer, faqReply, RESTO, HAS_LLM: !!API_KEY };
