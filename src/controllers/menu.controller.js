const MenuItem = require('../models/MenuItem');
const { translateText, translateMany } = require('../services/translate');

// Remplit les champs anglais a partir du francais (traduction automatique).
// Appele a la creation et quand le texte francais change.
async function withTranslations(data = {}) {
  const out = {};
  if (data.name != null) out.nameEn = await translateText(data.name, 'fr', 'en');
  if (data.description != null) out.descriptionEn = await translateText(data.description, 'fr', 'en');
  if (Array.isArray(data.accompagnements)) out.accompagnementsEn = await translateMany(data.accompagnements, 'fr', 'en');
  return out;
}

exports.getAll = async (req, res, next) => {
  try {
    const { category, featured, search, page = 1, limit = 20 } = req.query;
    const query = {};
    if (category) query.category = category;
    if (featured === 'true') query.featured = true;
    if (search) {
      const rx = { $regex: search, $options: 'i' };
      query.$or = [{ name: rx }, { nameEn: rx }, { description: rx }, { descriptionEn: rx }];
    }
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      MenuItem.find(query).sort({ featured: -1, createdAt: -1 }).skip(skip).limit(Number(limit)),
      MenuItem.countDocuments(query),
    ]);
    res.json({ items, total, page: Number(page), totalPages: Math.ceil(total / limit) });
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const item = await MenuItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Plat non trouvé' });
    res.json({ item });
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const en = await withTranslations(req.body);
    const item = await MenuItem.create({ ...req.body, ...en });
    res.status(201).json({ item });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    // On ne retraduit que les champs francais fournis dans la requete
    const toTranslate = {};
    if (req.body.name != null) toTranslate.name = req.body.name;
    if (req.body.description != null) toTranslate.description = req.body.description;
    if (Array.isArray(req.body.accompagnements)) toTranslate.accompagnements = req.body.accompagnements;
    const en = await withTranslations(toTranslate);
    const item = await MenuItem.findByIdAndUpdate(req.params.id, { ...req.body, ...en }, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ message: 'Plat non trouvé' });
    res.json({ item });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    await MenuItem.findByIdAndDelete(req.params.id);
    res.json({ message: 'Plat supprimé' });
  } catch (err) { next(err); }
};

exports.toggleAvailability = async (req, res, next) => {
  try {
    const item = await MenuItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Plat non trouvé' });
    item.isAvailable = !item.isAvailable;
    await item.save();
    res.json({ item });
  } catch (err) { next(err); }
};
