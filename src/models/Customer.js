const mongoose = require('mongoose');

// Client fidelite : collecte (avec consentement) pour offres, rappels
// d'anniversaire et invitations aux prochains evenements.
const customerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, default: '', trim: true, lowercase: true, maxlength: 160 },
  phone: { type: String, default: '', trim: true, maxlength: 40 },
  // Anniversaire stocke en jour/mois (l'annee n'est pas necessaire)
  birthdayDay: { type: Number, min: 1, max: 31 },
  birthdayMonth: { type: Number, min: 1, max: 12 },
  lang: { type: String, enum: ['fr', 'en'], default: 'fr' },
  consentEmail: { type: Boolean, default: true },
  consentWhatsapp: { type: Boolean, default: false },
  visits: { type: Number, default: 0 },
  points: { type: Number, default: 0 },
  source: { type: String, default: 'site' },
  lastBirthdayGreetingYear: { type: Number }, // evite d'envoyer deux fois la meme annee
}, { timestamps: true });

customerSchema.index({ email: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Customer', customerSchema);
