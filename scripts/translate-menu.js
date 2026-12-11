// Remplit les traductions anglaises manquantes des plats du menu (FR -> EN).
// A lancer une fois apres deploiement, puis a volonte :
//   node scripts/translate-menu.js            -> traduit les plats sans anglais
//   node scripts/translate-menu.js --all      -> retraduit TOUS les plats
require('dotenv').config();
const mongoose = require('mongoose');
const MenuItem = require('../src/models/MenuItem');
const { translateText, translateMany, TRANSLATE_PROVIDER } = require('../src/services/translate');

(async () => {
  const all = process.argv.includes('--all');
  await mongoose.connect(process.env.MONGODB_URI);
  const items = await MenuItem.find(all ? {} : {
    $or: [{ nameEn: { $in: ['', null] } }, { descriptionEn: { $in: ['', null] } }],
  });
  console.log(`Fournisseur : ${TRANSLATE_PROVIDER} · ${items.length} plat(s) a traiter`);
  let done = 0;
  for (const it of items) {
    it.nameEn = await translateText(it.name, 'fr', 'en');
    it.descriptionEn = await translateText(it.description, 'fr', 'en');
    if (Array.isArray(it.accompagnements) && it.accompagnements.length) {
      it.accompagnementsEn = await translateMany(it.accompagnements, 'fr', 'en');
    }
    await it.save();
    done += 1;
    process.stdout.write(`\r  ${done}/${items.length}  ${it.name.slice(0, 40)}`.padEnd(60));
  }
  console.log(`\nTermine : ${done} plat(s) traduit(s).`);
  await mongoose.disconnect();
})().catch((e) => { console.error('\nERREUR :', e.message); process.exit(1); });
