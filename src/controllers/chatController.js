const chatService = require('../services/chatService');
const WebSocket = require('ws');

// --- Chat Controllers ---
const getAllChats = async (req, res, next) => {
    try {
        const chats = await chatService.getChats();
        res.json({ chats });
    } catch (error) {
        next(error);
    }
};

const createNewChat = async (req, res, next) => {
    try {
        const { name, description } = req.body;
        const chat = await chatService.createChat(name, description, req.user.id);
        res.status(201).json({ chat });
    } catch (error) {
        next(error);
    }
};

const updateChatInfo = async (req, res, next) => {
    try {
        const chat = await chatService.updateChat(req.params.id, req.body.name, req.body.description, req.user.id);
        res.json({ chat });
    } catch (error) {
        res.status(403);
        next(error);
    }
};

const deleteChatItem = async (req, res, next) => {
    try {
        await chatService.deleteChat(req.params.id, req.user.id);
        res.json({ success: true, message: 'Chat deleted' });
    } catch (error) {
        res.status(403);
        next(error);
    }
};

// --- Message Controllers ---
const getChatMessages = async (req, res, next) => {
    try {
        const messages = await chatService.getMessages(req.params.id);
        res.json({ messages });
    } catch (error) {
        next(error);
    }
};

const sendChatMessage = async (req, res, next) => {
    try {
        const { text } = req.body;
        const chatId = req.params.id;
        const message = await chatService.createMessage(text, chatId, req.user.id);

        // WebSocket Broadcast
        const wss = req.app.get('wss');
        if (wss) {
            const broadcastData = JSON.stringify({
                type: 'new_message',
                message
            });
            wss.clients.forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(broadcastData);
                }
            });
        }

        res.status(201).json({ message });
    } catch (error) {
        next(error);
    }
};

const editMessage = async (req, res, next) => {
    try {
        const message = await chatService.updateMessage(req.params.id, req.body.text, req.user.id);
        
        // Broadcast Update
        const wss = req.app.get('wss');
        if (wss) {
            wss.clients.forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({ type: 'message_updated', message }));
                }
            });
        }

        res.json({ message });
    } catch (error) {
        res.status(403);
        next(error);
    }
};

const removeMessage = async (req, res, next) => {
    try {
        const msg = await chatService.deleteMessage(req.params.id, req.user.id);
        
        // Broadcast Delete
        const wss = req.app.get('wss');
        if (wss) {
            wss.clients.forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(JSON.stringify({ type: 'message_deleted', messageId: req.params.id, chatId: msg.chat_id }));
                }
            });
        }

        res.json({ success: true });
    } catch (error) {
        res.status(403);
        next(error);
    }
};

module.exports = {
    getAllChats, createNewChat, updateChatInfo, deleteChatItem,
    getChatMessages, sendChatMessage, editMessage, removeMessage
};
