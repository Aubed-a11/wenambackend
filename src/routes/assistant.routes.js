const express = require('express');
const router = express.Router();
const a = require('../controllers/assistant.controller');
const { verifyToken, isAdmin } = require('../middleware/auth.middleware');

// Public : chat de l'assistant + reservation directe
router.post('/chat', a.chat);
router.post('/reservation', a.reservation);

// WhatsApp (Meta Cloud API)
router.get('/whatsapp', a.whatsappVerify);
router.post('/whatsapp', a.whatsappWebhook);

// Admin : reservations
router.get('/admin/reservations', verifyToken, isAdmin, a.listReservations);
router.patch('/admin/reservations/:id', verifyToken, isAdmin, a.updateReservation);

module.exports = router;
