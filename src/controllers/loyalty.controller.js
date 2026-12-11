const Customer = require('../models/Customer');
const { sendInvitations } = require('../services/loyalty');

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Accepte "JJ/MM", "JJ-MM" ou {day, month}
function parseBirthday(b) {
  if (b && typeof b === 'object' && (b.day || b.month)) return { day: +b.day || undefined, month: +b.month || undefined };
  const m = String(b || '').match(/^(\d{1,2})[\/\-.](\d{1,2})/);
  if (!m) return {};
  const day = +m[1]; const month = +m[2];
  if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
  return {};
}

// POST /api/loyalty/signup  (public)
exports.signup = async (req, res, next) => {
  try {
    const b = req.body || {};
    const name = clean(b.name, 120);
    const email = clean(b.email, 160).toLowerCase();
    if (!name || !email) return res.status(400).json({ message: 'Nom et e-mail requis' });
    const { day, month } = parseBirthday(b.birthday);
    const doc = {
      name,
      phone: clean(b.phone, 40),
      lang: b.lang === 'en' ? 'en' : 'fr',
      consentEmail: b.consentEmail !== false,
      consentWhatsapp: !!b.consentWhatsapp,
      source: clean(b.source, 40) || 'site',
    };
    if (day) doc.birthdayDay = day;
    if (month) doc.birthdayMonth = month;
    // upsert par e-mail (evite les doublons)
    const c = await Customer.findOneAndUpdate({ email }, { $set: doc, $setOnInsert: { email } }, { new: true, upsert: true, setDefaultsOnInsert: true });
    res.status(201).json({ ok: true, id: c._id });
  } catch (err) {
    if (err && err.code === 11000) return res.status(200).json({ ok: true, duplicate: true });
    next(err);
  }
};

// GET /api/loyalty/admin/customers
exports.listCustomers = async (req, res, next) => {
  try {
    const items = await Customer.find().sort({ createdAt: -1 }).limit(2000).lean();
    res.json({ items, total: items.length });
  } catch (err) { next(err); }
};

// POST /api/loyalty/admin/invite  { title, when, where, url, message, lang? }
exports.invite = async (req, res, next) => {
  try {
    const ev = {
      title: clean(req.body.title, 160),
      when: clean(req.body.when, 120),
      where: clean(req.body.where, 160),
      url: clean(req.body.url, 300),
      message: clean(req.body.message, 600),
    };
    if (!ev.title) return res.status(400).json({ message: 'Titre requis' });
    const filter = (req.body.lang === 'fr' || req.body.lang === 'en') ? { lang: req.body.lang } : {};
    const sent = await sendInvitations(ev, filter);
    res.json({ ok: true, sent });
  } catch (err) { next(err); }
};
