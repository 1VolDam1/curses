const express = require('express');
const router = express.Router();
const Joi = require('joi');
const { protect } = require('../middleware/auth');
const chatController = require('../controllers/chatController');

// Validation Helper
const validate = (schema) => (req, res, next) => {
    const { error } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({ message: error.details[0].message });
    }
    next();
};

// --- Schemas ---
const chatSchema = Joi.object({
    name: Joi.string().min(2).required(),
    description: Joi.string().allow('').optional()
});

const messageSchema = Joi.object({
    text: Joi.string().required()
});

// --- Chat Routes (Mounted at /api) ---

// 1. Chats
router.get('/chats', protect, chatController.getAllChats);
router.post('/chats', protect, validate(chatSchema), chatController.createNewChat);
router.put('/chats/:id', protect, validate(chatSchema), chatController.updateChatInfo);
router.delete('/chats/:id', protect, chatController.deleteChatItem);

// 2. Messages within Chats
router.get('/chats/:id/messages', protect, chatController.getChatMessages);
router.post('/chats/:id/messages', protect, validate(messageSchema), chatController.sendChatMessage);

// 3. Direct Message Operations
router.put('/messages/:id', protect, validate(messageSchema), chatController.editMessage);
router.delete('/messages/:id', protect, chatController.removeMessage);

module.exports = router;
