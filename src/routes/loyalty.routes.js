const express = require('express');
const router = express.Router();
const l = require('../controllers/loyalty.controller');
const { verifyToken, isAdmin } = require('../middleware/auth.middleware');

router.post('/signup', l.signup); // public (inscription fidelite)
router.get('/admin/customers', verifyToken, isAdmin, l.listCustomers);
router.post('/admin/invite', verifyToken, isAdmin, l.invite);

module.exports = router;
