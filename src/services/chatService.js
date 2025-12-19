const db = require('../config/db');

// --- Chats ---
const getChats = async () => {
    // Left join to get the very last message for each chat to display in the list
    const chats = await db.query(`
        SELECT c.*, 
        (SELECT text FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message_text,
        (SELECT created_at FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message_time
        FROM chats c 
        ORDER BY last_message_time DESC
    `);
    
    return chats.map(c => ({
        ...c,
        lastMessage: c.last_message_text ? { text: c.last_message_text, time: c.last_message_time } : null
    }));
};

const createChat = async (name, description, userId) => {
    const result = await db.runQuery(
        'INSERT INTO chats (name, description, user_id) VALUES (?, ?, ?)',
        [name, description, userId]
    );
    return { id: result.lastID, name, description, user_id: userId, created_at: new Date() };
};

const updateChat = async (id, name, description, userId) => {
    const chat = await db.getOne('SELECT * FROM chats WHERE id = ?', [id]);
    if (!chat) throw new Error('Chat not found');
    if (chat.user_id !== userId) throw new Error('Not authorized to update this chat');

    await db.runQuery('UPDATE chats SET name = ?, description = ? WHERE id = ?', [name, description, id]);
    return { ...chat, name, description };
};

const deleteChat = async (id, userId) => {
    const chat = await db.getOne('SELECT * FROM chats WHERE id = ?', [id]);
    if (!chat) throw new Error('Chat not found');
    if (chat.user_id !== userId) throw new Error('Not authorized to delete this chat');
    
    // Cascade delete messages handled by SQL definition usually, but we can ensure it here if needed
    await db.runQuery('DELETE FROM messages WHERE chat_id = ?', [id]);
    await db.runQuery('DELETE FROM chats WHERE id = ?', [id]);
    return true;
};

// --- Messages ---
const getMessages = async (chatId) => {
    const messages = await db.query(`
        SELECT m.*, u.name as user_name 
        FROM messages m 
        JOIN users u ON m.user_id = u.id 
        WHERE m.chat_id = ? 
        ORDER BY m.created_at ASC
    `, [chatId]);
    return messages;
};

const createMessage = async (text, chatId, userId) => {
    const result = await db.runQuery(
        'INSERT INTO messages (text, chat_id, user_id) VALUES (?, ?, ?)',
        [text, chatId, userId]
    );
    
    // Fetch the inserted message with user details
    const newMessage = await db.getOne(`
        SELECT m.*, u.name as user_name 
        FROM messages m 
        JOIN users u ON m.user_id = u.id 
        WHERE m.id = ?
    `, [result.lastID]);
    
    return newMessage;
};

const updateMessage = async (id, text, userId) => {
    const msg = await db.getOne('SELECT * FROM messages WHERE id = ?', [id]);
    if (!msg) throw new Error('Message not found');
    if (msg.user_id !== userId) throw new Error('Not authorized');

    await db.runQuery('UPDATE messages SET text = ?, is_edited = 1 WHERE id = ?', [text, id]);
    
    // Return updated structure
    return { ...msg, text, edited: true };
};

const deleteMessage = async (id, userId) => {
    const msg = await db.getOne('SELECT * FROM messages WHERE id = ?', [id]);
    if (!msg) throw new Error('Message not found');
    if (msg.user_id !== userId) throw new Error('Not authorized');
    
    await db.runQuery('DELETE FROM messages WHERE id = ?', [id]);
    return msg; 
};

module.exports = {
    getChats, createChat, updateChat, deleteChat,
    getMessages, createMessage, updateMessage, deleteMessage
};
