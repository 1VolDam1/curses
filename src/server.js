const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const cors = require('cors');
require('dotenv').config();

const { notFound, errorHandler } = require('./middleware/error');
const authRoutes = require('./routes/auth');
const chatRoutes = require('./routes/chat');

// App Setup
const app = express();
const server = http.createServer(app);

// Middleware
app.use(cors());
app.use(express.json());

// Static Frontend
app.use(express.static(path.join(__dirname, '../public')));

// API Routes
app.use('/api/auth', authRoutes); // Mounted at /api/auth
app.use('/api', chatRoutes);      // Mounted at /api, so routes are /api/chats, /api/messages, etc.

// Error Handling
app.use(notFound);
app.use(errorHandler);

// WebSocket Setup
const wss = new WebSocketServer({ server });

// Attach WSS to app so controllers can access it
app.set('wss', wss);

wss.on('connection', (ws) => {
    console.log('New WebSocket client connected');

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            
            // Simple Auth Check via WS
            if (data.type === 'auth') {
                ws.userToken = data.token;
            }
            
            // Handle Typing Indicators
            if (data.type === 'typing') {
                wss.clients.forEach(client => {
                    if (client !== ws && client.readyState === ws.OPEN) {
                        client.send(JSON.stringify(data));
                    }
                });
            }
        } catch (e) {
            console.error('WS Error:', e);
        }
    });

    ws.on('close', () => {
        console.log('Client disconnected');
    });
});

// Start Server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    console.log(`Frontend accessible at http://localhost:${PORT}`);
});
