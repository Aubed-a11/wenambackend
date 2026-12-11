const Feedback = require('../models/Feedback');
const MenuItem = require('../models/MenuItem');

const clean = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Recalcule la note moyenne d'un plat a partir des avis approuves
async function recomputeItemRating(menuItemId) {
  if (!menuItemId) return;
  const avis = await Feedback.find({ menuItem: menuItemId, isApproved: true }).select('rating').lean();
  const n = avis.length;
  const avg = n ? avis.reduce((s, a) => s + a.rating, 0) / n : 0;
  await MenuItem.findByIdAndUpdate(menuItemId, { rating: Math.round(avg * 10) / 10, reviewCount: n });
}

// POST /api/feedback  (public)
exports.create = async (req, res, next) => {
  try {
    const rating = parseInt(req.body.rating, 10);
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ message: 'Note entre 1 et 5 requise' });
    const fb = await Feedback.create({
      name: clean(req.body.name, 120),
      rating,
      comment: clean(req.body.comment, 1000),
      menuItem: req.body.menuItem || undefined,
      email: clean(req.body.email, 160).toLowerCase(),
      source: ['site', 'qr', 'event'].includes(req.body.source) ? req.body.source : 'site',
      lang: req.body.lang === 'en' ? 'en' : 'fr',
    });
    res.status(201).json({ ok: true, id: fb._id });
  } catch (err) { next(err); }
};

// GET /api/feedback  (public : avis approuves)
exports.listPublic = async (req, res, next) => {
  try {
    const items = await Feedback.find({ isApproved: true }).sort({ createdAt: -1 }).limit(50)
      .populate('menuItem', 'name nameEn').lean();
    res.json({ items });
  } catch (err) { next(err); }
};

// GET /api/feedback/admin
exports.listAll = async (req, res, next) => {
  try {
    const items = await Feedback.find().sort({ createdAt: -1 }).limit(500).populate('menuItem', 'name').lean();
    res.json({ items });
  } catch (err) { next(err); }
};

// PATCH /api/feedback/:id/approve  { isApproved }
exports.approve = async (req, res, next) => {
  try {
    const fb = await Feedback.findByIdAndUpdate(req.params.id, { isApproved: req.body.isApproved !== false }, { new: true });
    if (!fb) return res.status(404).json({ message: 'introuvable' });
    await recomputeItemRating(fb.menuItem);
    res.json({ item: fb });
  } catch (err) { next(err); }
};

// DELETE /api/feedback/:id
exports.remove = async (req, res, next) => {
  try {
    const fb = await Feedback.findByIdAndDelete(req.params.id);
    if (fb) await recomputeItemRating(fb.menuItem);
    res.json({ ok: true });
  } catch (err) { next(err); }
};
