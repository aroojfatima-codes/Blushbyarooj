const express = require('express');
const router = express.Router();
const { createMessage, getMessages, updateMessage } = require('../controllers/messageController');
const { protect, admin } = require('../middleware/auth');

router.route('/').post(createMessage).get(protect, admin, getMessages);
router.put('/:id', protect, admin, updateMessage);

module.exports = router;
