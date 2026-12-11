const mongoose = require('mongoose');

// Avis public laisse par un invite (sans compte), ex. via QR a l'evenement.
const feedbackSchema = new mongoose.Schema({
  name: { type: String, default: '', trim: true, maxlength: 120 },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, default: '', maxlength: 1000 },
  menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'MenuItem' },
  email: { type: String, default: '', trim: true, lowercase: true, maxlength: 160 },
  source: { type: String, enum: ['site', 'qr', 'event'], default: 'site' },
  lang: { type: String, enum: ['fr', 'en'], default: 'fr' },
  isApproved: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model('Feedback', feedbackSchema);
