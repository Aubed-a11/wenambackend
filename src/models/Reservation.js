const mongoose = require('mongoose');

// Reservation de table prise via l'assistant (site ou WhatsApp) ou le formulaire.
const reservationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 40 },
  date: { type: String, default: '', trim: true, maxlength: 60 },   // libelle libre : "24 juillet", "ce soir"...
  time: { type: String, default: '', trim: true, maxlength: 40 },
  people: { type: Number, default: 1, min: 1, max: 100 },
  note: { type: String, default: '', maxlength: 500 },
  lang: { type: String, enum: ['fr', 'en'], default: 'fr' },
  source: { type: String, enum: ['site', 'whatsapp', 'form'], default: 'site' },
  status: { type: String, enum: ['new', 'confirmed', 'cancelled'], default: 'new' },
}, { timestamps: true });

module.exports = mongoose.model('Reservation', reservationSchema);
