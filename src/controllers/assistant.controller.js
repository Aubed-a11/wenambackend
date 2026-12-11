const Reservation = require('../models/Reservation');
const { answer, RESTO } = require('../services/assistant');
const wa = require('../services/whatsapp');

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Normalise une liste de messages venant du client
function sanitizeMessages(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map((m) => ({ role: m.role, content: clean(m.content, 1000) }));
}

async function saveReservation(data, { source, lang }) {
  if (!data || !data.name || !data.phone) return null;
  return Reservation.create({
    name: clean(data.name, 120),
    phone: clean(data.phone, 40),
    date: clean(data.date, 60),
    time: clean(data.time, 40),
    people: Math.max(1, Math.min(100, parseInt(data.people, 10) || 1)),
    lang: lang === 'en' ? 'en' : 'fr',
    source,
  });
}

// POST /api/assistant/chat  { messages:[{role,content}], lang }
exports.chat = async (req, res, next) => {
  try {
    const lang = req.body.lang === 'en' ? 'en' : 'fr';
    const messages = sanitizeMessages(req.body.messages);
    if (!messages.length) return res.status(400).json({ message: 'messages requis' });
    const { reply, reservation } = await answer(messages, lang);
    let saved = null;
    if (reservation) saved = await saveReservation(reservation, { source: 'site', lang });
    res.json({ reply, reservationSaved: !!saved });
  } catch (err) { next(err); }
};

// POST /api/assistant/reservation  (formulaire direct, sans LLM)
exports.reservation = async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!clean(b.name, 120) || !clean(b.phone, 40)) return res.status(400).json({ message: 'Nom et téléphone requis' });
    const r = await saveReservation(b, { source: 'form', lang: b.lang });
    r.note = clean(b.note, 500);
    await r.save();
    res.status(201).json({ ok: true, id: r._id });
  } catch (err) { next(err); }
};

// GET /api/assistant/admin/reservations
exports.listReservations = async (req, res, next) => {
  try {
    const items = await Reservation.find().sort({ createdAt: -1 }).limit(500).lean();
    res.json({ items });
  } catch (err) { next(err); }
};

// PATCH /api/assistant/admin/reservations/:id  { status }
exports.updateReservation = async (req, res, next) => {
  try {
    const status = ['new', 'confirmed', 'cancelled'].includes(req.body.status) ? req.body.status : undefined;
    if (!status) return res.status(400).json({ message: 'statut invalide' });
    const r = await Reservation.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!r) return res.status(404).json({ message: 'introuvable' });
    res.json({ item: r });
  } catch (err) { next(err); }
};

// ─── WhatsApp (API Cloud Meta) ──────────────────────────────────────────────
// Verification du webhook (GET) demandee par Meta a la configuration
exports.whatsappVerify = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token && token === wa.VERIFY_TOKEN) return res.status(200).send(challenge);
  return res.sendStatus(403);
};

// Historique minimal par numero (memoire process), pour suivre une reservation
const histories = new Map();
const pushHistory = (phone, role, content) => {
  const h = histories.get(phone) || [];
  h.push({ role, content: clean(content, 1000) });
  while (h.length > 12) h.shift();
  histories.set(phone, h);
  return h;
};

// Reception des messages (POST). On repond tout de suite 200 a Meta.
exports.whatsappWebhook = async (req, res) => {
  res.sendStatus(200); // accuse reception immediat (Meta reessaie sinon)
  try {
    const msg = wa.parseIncoming(req.body);
    if (!msg || !msg.text) return;
    const lang = /^(hi|hello|good|please|thanks|the )/i.test(msg.text) ? 'en' : 'fr';
    const h = pushHistory(msg.from, 'user', msg.text);
    const { reply, reservation } = await answer(h, lang);
    pushHistory(msg.from, 'assistant', reply);
    if (reservation) {
      await saveReservation({ ...reservation, phone: reservation.phone || msg.from }, { source: 'whatsapp', lang });
    }
    await wa.sendText(msg.from, reply);
  } catch (err) {
    console.warn('[assistant/whatsapp]', err.message);
  }
};
