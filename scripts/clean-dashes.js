// Enleve les tirets typographiques (cadratin — et demi-cadratin –), et les
// tirets ASCII utilises comme separateurs (" - "), dans les textes du menu.
// Les traits d'union des mots composes (ouest-africaine, sur-mesure...) restent.
//   node scripts/clean-dashes.js         -> nettoie et enregistre
//   node scripts/clean-dashes.js --dry   -> montre ce qui changerait, sans enregistrer
require('dotenv').config();
const mongoose = require('mongoose');
const MenuItem = require('../src/models/MenuItem');
const TicketEvent = require('../src/models/TicketEvent');

const DRY = process.argv.includes('--dry');

// Remplace les tirets separateurs par une virgule, garde les traits d'union internes.
function clean(s) {
  if (typeof s !== 'string') return s;
  const out = s
    .replace(/\s*[\u2014\u2013]\s*/g, ', ') // — ou – (avec espaces eventuels) -> ", "
    .replace(/\s+-\s+/g, ', ')              // " - " (tiret ASCII entoure d'espaces) -> ", "
    .replace(/\s*,\s*,\s*/g, ', ')          // evite les doubles virgules
    .replace(/\s+([.,;:!?])/g, '$1')        // pas d'espace avant une ponctuation
    .replace(/\s{2,}/g, ' ')                // espaces multiples
    .replace(/^\s*,\s*/, '')                // virgule en tete
    .trim();
  return out;
}
const cleanArr = (a) => (Array.isArray(a) ? a.map(clean) : a);

let changed = 0;
const note = (label, before, after) => {
  if (before !== after) { changed += 1; if (DRY) console.log(`  ${label}\n    - ${before}\n    + ${after}`); }
};

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);

  // 1) Menu a la carte (MenuItem)
  const items = await MenuItem.find({});
  let touchedItems = 0;
  for (const it of items) {
    let touched = false;
    for (const f of ['name', 'nameEn', 'description', 'descriptionEn']) {
      const v = clean(it[f]);
      if (v !== it[f]) { note(`[menu/${f}]`, it[f], v); it[f] = v; touched = true; }
    }
    for (const f of ['accompagnements', 'accompagnementsEn']) {
      if (Array.isArray(it[f])) {
        const v = cleanArr(it[f]);
        if (JSON.stringify(v) !== JSON.stringify(it[f])) { note(`[menu/${f}]`, it[f].join(' | '), v.join(' | ')); it[f] = v; touched = true; }
      }
    }
    if (touched) { touchedItems += 1; if (!DRY) await it.save(); }
  }
  console.log(`Menu a la carte : ${touchedItems}/${items.length} plat(s) nettoye(s).`);

  // 2) Menu buffet + lieu + partenaires (TicketEvent)
  const ev = await TicketEvent.findOne({ slug: 'miawezon' });
  if (ev) {
    let evTouched = false;
    const bi = (obj) => { if (obj && typeof obj === 'object') { for (const k of ['fr', 'en']) { const v = clean(obj[k]); if (v !== obj[k]) { note(`[event/${k}]`, obj[k], v); obj[k] = v; evTouched = true; } } } };
    (ev.menu || []).forEach((sec) => (sec.items || []).forEach((i) => { bi(i.name); bi(i.desc); }));
    bi(ev.venue); bi(ev.eventDateLabel); bi(ev.eventTimeLabel);
    { const v = clean(ev.venueAddress); if (v !== ev.venueAddress) { note('[event/venueAddress]', ev.venueAddress, v); ev.venueAddress = v; evTouched = true; } }
    (ev.partners || []).forEach((p) => { const n = clean(p.name); if (n !== p.name) { note('[event/partner.name]', p.name, n); p.name = n; evTouched = true; } bi(p.description); });
    if (evTouched) { ev.markModified('menu'); ev.markModified('partners'); if (!DRY) await ev.save(); console.log('Evenement MIAWEZON : textes nettoyes.'); }
    else console.log('Evenement MIAWEZON : rien a changer.');
  }

  console.log(`${DRY ? '[DRY] ' : ''}Total champs modifies : ${changed}`);
  await mongoose.disconnect();
})().catch((e) => { console.error('\nERREUR :', e.message); process.exit(1); });
