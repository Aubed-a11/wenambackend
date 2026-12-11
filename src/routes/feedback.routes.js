const express = require('express');
const router = express.Router();
const fb = require('../controllers/feedback.controller');
const { verifyToken, isAdmin } = require('../middleware/auth.middleware');

router.get('/', fb.listPublic);
router.post('/', fb.create); // public (avis invite)
router.get('/admin', verifyToken, isAdmin, fb.listAll);
router.patch('/:id/approve', verifyToken, isAdmin, fb.approve);
router.delete('/:id', verifyToken, isAdmin, fb.remove);

module.exports = router;
