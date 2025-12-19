// ========================================
// Конфигурация API
// ========================================
const API_BASE = '/api';
const WS_URL = location.origin.replace(/^http/, 'ws');

// ========================================
// Состояние приложения
// ========================================
let state = {
    user: null,
    token: null,
    chats: [],
    currentChat: null,
    messages: [],
    ws: null,
    isDemoMode: false
};

// ========================================
// Утилиты
// ========================================
function showNotification(message, type = 'info') {
    const container = document.getElementById('notifications');
    const notification = document.createElement('div');
    
    const colors = {
        success: 'bg-green-600',
        error: 'bg-red-600',
        info: 'bg-blue-600',
        warning: 'bg-yellow-600'
    };
    
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        info: 'fa-info-circle',
        warning: 'fa-exclamation-triangle'
    };
    
    notification.className = `${colors[type]} px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 fade-in max-w-sm`;
    notification.innerHTML = `
        <i class="fas ${icons[type]}"></i>
        <span class="flex-1">${message}</span>
        <button onclick="this.parentElement.remove()" class="hover:opacity-70">
            <i class="fas fa-times"></i>
        </button>
    `;
    
    container.appendChild(notification);
    
    setTimeout(() => notification.remove(), 5000);
}

function formatTime(date) {
    return new Date(date).toLocaleTimeString('ru-RU', { 
        hour: '2-digit', 
        minute: '2-digit' 
    });
}

function formatDate(date) {
    const d = new Date(date);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (d.toDateString() === today.toDateString()) return 'Сегодня';
    if (d.toDateString() === yesterday.toDateString()) return 'Вчера';
    
    return d.toLocaleDateString('ru-RU', { 
        day: 'numeric', 
        month: 'long' 
    });
}

function getInitials(name) {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

function generateColor(str) {
    const colors = [
        'from-blue-500 to-purple-500',
        'from-green-500 to-teal-500',
        'from-orange-500 to-red-500',
        'from-pink-500 to-rose-500',
        'from-indigo-500 to-blue-500',
        'from-yellow-500 to-orange-500'
    ];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

// ========================================
// API запросы
// ========================================
async function apiRequest(endpoint, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...options.headers
    };
    
    if (state.token) {
        headers['Authorization'] = `Bearer ${state.token}`;
    }
    
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
            ...options,
            headers
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.message || 'Ошибка запроса');
        }
        
        return data;
    } catch (error) {
        if (error.message === 'Failed to fetch') {
            // Демо режим при отсутствии сервера
            return handleDemoRequest(endpoint, options);
        }
        throw error;
    }
}

// ========================================
// Демо режим (работает без сервера)
// ========================================
function handleDemoRequest(endpoint, options = {}) {
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    
    // Имитация API ответов
    if (endpoint === '/auth/register' && method === 'POST') {
        const user = { id: Date.now(), name: body.name, email: body.email };
        return { token: 'demo_token_' + Date.now(), user };
    }
    
    if (endpoint === '/auth/login' && method === 'POST') {
        const user = { id: 1, name: 'Demo User', email: body.email };
        return { token: 'demo_token_' + Date.now(), user };
    }
    
    if (endpoint === '/chats' && method === 'GET') {
        return { chats: state.chats };
    }
    
    if (endpoint === '/chats' && method === 'POST') {
        const chat = { 
            id: Date.now(), 
            name: body.name, 
            description: body.description,
            user_id: state.user.id,
            created_at: new Date().toISOString(),
            lastMessage: null
        };
        state.chats.push(chat);
        return { chat };
    }
    
    if (endpoint.match(/\/chats\/\d+$/) && method === 'PUT') {
        const chatId = parseInt(endpoint.split('/').pop());
        const chat = state.chats.find(c => c.id === chatId);
        if (chat) {
            chat.name = body.name;
            chat.description = body.description;
        }
        return { chat };
    }
    
    if (endpoint.match(/\/chats\/\d+$/) && method === 'DELETE') {
        const chatId = parseInt(endpoint.split('/').pop());
        state.chats = state.chats.filter(c => c.id !== chatId);
        return { success: true };
    }
    
    if (endpoint.match(/\/chats\/\d+\/messages$/) && method === 'GET') {
        return { messages: state.messages.filter(m => m.chat_id === state.currentChat?.id) };
    }
    
    if (endpoint.match(/\/chats\/\d+\/messages$/) && method === 'POST') {
        const message = {
            id: Date.now(),
            text: body.text,
            chat_id: state.currentChat.id,
            user_id: state.user.id,
            user_name: state.user.name,
            created_at: new Date().toISOString(),
            isOwn: true
        };
        state.messages.push(message);
        
        // Обновляем последнее сообщение в чате
        const chat = state.chats.find(c => c.id === state.currentChat.id);
        if (chat) {
            chat.lastMessage = { text: body.text, time: message.created_at };
        }
        
        return { message };
    }
    
    if (endpoint.match(/\/messages\/\d+$/) && method === 'PUT') {
        const msgId = parseInt(endpoint.split('/').pop());
        const message = state.messages.find(m => m.id === msgId);
        if (message) {
            message.text = body.text;
            message.edited = true;
        }
        return { message };
    }
    
    if (endpoint.match(/\/messages\/\d+$/) && method === 'DELETE') {
        const msgId = parseInt(endpoint.split('/').pop());
        state.messages = state.messages.filter(m => m.id !== msgId);
        return { success: true };
    }
    
    return {};
}

function enterDemoMode() {
    state.isDemoMode = true;
    state.user = { id: 1, name: 'Demo User', email: 'demo@example.com' };
    state.token = 'demo_token';
    
    // Добавляем демо чаты
    state.chats = [
        { 
            id: 1, 
            name: 'Общий чат', 
            description: 'Чат для общения',
            user_id: 1, 
            created_at: new Date().toISOString(),
            lastMessage: { text: 'Привет! Добро пожаловать в демо режим!', time: new Date().toISOString() }
        },
        { 
            id: 2, 
            name: 'Рабочие вопросы', 
            description: 'Обсуждение рабочих задач',
            user_id: 1, 
            created_at: new Date().toISOString(),
            lastMessage: null
        }
    ];
    
    // Добавляем демо сообщения
    state.messages = [
        { id: 1, text: 'Привет! Это демо режим чата.', chat_id: 1, user_id: 2, user_name: 'System', created_at: new Date(Date.now() - 60000).toISOString(), isOwn: false },
        { id: 2, text: 'Здесь вы можете протестировать все функции приложения.', chat_id: 1, user_id: 2, user_name: 'System', created_at: new Date(Date.now() - 30000).toISOString(), isOwn: false },
        { id: 3, text: 'Попробуйте отправить сообщение, создать новый чат или отредактировать существующий!', chat_id: 1, user_id: 2, user_name: 'System', created_at: new Date().toISOString(), isOwn: false }
    ];
    
    localStorage.setItem('chat_token', state.token);
    localStorage.setItem('chat_user', JSON.stringify(state.user));
    
    showChatApp();
    renderChats();
    showNotification('Добро пожаловать в демо режим!', 'success');
}

// ========================================
// WebSocket
// ========================================
function connectWebSocket() {
    if (state.isDemoMode) return;
    
    try {
        state.ws = new WebSocket(WS_URL);
        
        state.ws.onopen = () => {
            console.log('WebSocket connected');
            updateConnectionStatus(true);
            
            // Аутентификация по WebSocket
            state.ws.send(JSON.stringify({
                type: 'auth',
                token: state.token
            }));
        };
        
        state.ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            handleWebSocketMessage(data);
        };
        
        state.ws.onclose = () => {
            console.log('WebSocket disconnected');
            updateConnectionStatus(false);
            
            // Переподключение через 3 секунды
            setTimeout(connectWebSocket, 3000);
        };
        
        state.ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    } catch (error) {
        console.error('WebSocket connection failed:', error);
        updateConnectionStatus(false);
    }
}

function handleWebSocketMessage(data) {
    switch (data.type) {
        case 'new_message':
            if (state.currentChat && data.message.chat_id === state.currentChat.id) {
                addMessageToUI(data.message);
            }
            updateChatLastMessage(data.message.chat_id, data.message);
            break;
            
        case 'message_updated':
            updateMessageInUI(data.message);
            break;
            
        case 'message_deleted':
            removeMessageFromUI(data.messageId);
            break;
            
        case 'typing':
            showTypingIndicator(data.chatId, data.userName);
            break;
    }
}

function updateConnectionStatus(connected) {
    const status = document.getElementById('connectionStatus');
    if (connected) {
        status.innerHTML = `
            <span class="w-2 h-2 bg-green-500 rounded-full pulse-dot"></span>
            <span class="hidden sm:inline">Подключено</span>
        `;
    } else {
        status.innerHTML = `
            <span class="w-2 h-2 bg-red-500 rounded-full"></span>
            <span class="hidden sm:inline">Отключено</span>
        `;
    }
}

// ========================================
// Аутентификация
// ========================================
function switchAuthTab(tab) {
    const loginTab = document.getElementById('loginTab');
    const registerTab = document.getElementById('registerTab');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    
    if (tab === 'login') {
        loginTab.classList.add('bg-blue-600', 'text-white');
        loginTab.classList.remove('text-slate-400');
        registerTab.classList.remove('bg-blue-600', 'text-white');
        registerTab.classList.add('text-slate-400');
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
    } else {
        registerTab.classList.add('bg-blue-600', 'text-white');
        registerTab.classList.remove('text-slate-400');
        loginTab.classList.remove('bg-blue-600', 'text-white');
        loginTab.classList.add('text-slate-400');
        registerForm.classList.remove('hidden');
        loginForm.classList.add('hidden');
    }
}

async function handleLogin(event) {
    event.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    try {
        const data = await apiRequest('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });
        
        state.token = data.token;
        state.user = data.user;
        
        localStorage.setItem('chat_token', state.token);
        localStorage.setItem('chat_user', JSON.stringify(state.user));
        
        showChatApp();
        loadChats();
        connectWebSocket();
        
        showNotification('Добро пожаловать!', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

async function handleRegister(event) {
    event.preventDefault();
    
    const name = document.getElementById('registerName').value;
    const email = document.getElementById('registerEmail').value;
    const password = document.getElementById('registerPassword').value;
    const passwordConfirm = document.getElementById('registerPasswordConfirm').value;
    
    if (password !== passwordConfirm) {
        showNotification('Пароли не совпадают', 'error');
        return;
    }
    
    try {
        const data = await apiRequest('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ name, email, password })
        });
        
        state.token = data.token;
        state.user = data.user;
        
        localStorage.setItem('chat_token', state.token);
        localStorage.setItem('chat_user', JSON.stringify(state.user));
        
        showChatApp();
        loadChats();
        connectWebSocket();
        
        showNotification('Регистрация успешна!', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

function logout() {
    state.token = null;
    state.user = null;
    state.chats = [];
    state.currentChat = null;
    state.messages = [];
    state.isDemoMode = false;
    
    if (state.ws) {
        state.ws.close();
    }
    
    localStorage.removeItem('chat_token');
    localStorage.removeItem('chat_user');
    
    document.getElementById('authScreen').classList.remove('hidden');
    document.getElementById('chatApp').classList.add('hidden');
    
    showNotification('Вы вышли из системы', 'info');
}

function showChatApp() {
    document.getElementById('authScreen').classList.add('hidden');
    document.getElementById('chatApp').classList.remove('hidden');
    
    document.getElementById('userName').textContent = state.user.name;
    document.getElementById('profileEmail').textContent = state.user.email;
    document.getElementById('userAvatar').textContent = getInitials(state.user.name);
}

// ========================================
// Чаты
// ========================================
async function loadChats() {
    try {
        const data = await apiRequest('/chats');
        state.chats = data.chats || [];
        renderChats();
    } catch (error) {
        showNotification('Ошибка загрузки чатов', 'error');
    }
}

function renderChats() {
    const container = document.getElementById('chatsList');
    
    if (state.chats.length === 0) {
        container.innerHTML = `
            <div class="text-center py-8 text-slate-500">
                <i class="fas fa-comments text-3xl mb-2"></i>
                <p>Нет чатов</p>
                <p class="text-sm">Создайте первый чат</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = state.chats.map(chat => `
        <div onclick="selectChat(${chat.id})" 
            class="chat-item p-3 rounded-xl cursor-pointer transition-all hover:bg-slate-700 ${state.currentChat?.id === chat.id ? 'bg-slate-700' : ''} slide-in"
            data-chat-id="${chat.id}">
            <div class="flex items-center gap-3">
                <div class="w-12 h-12 bg-gradient-to-br ${generateColor(chat.name)} rounded-full flex items-center justify-center font-semibold flex-shrink-0">
                    ${getInitials(chat.name)}
                </div>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between">
                        <h3 class="font-medium truncate">${chat.name}</h3>
                        ${chat.lastMessage ? `<span class="text-xs text-slate-400">${formatTime(chat.lastMessage.time)}</span>` : ''}
                    </div>
                    <p class="text-sm text-slate-400 truncate">
                        ${chat.lastMessage ? chat.lastMessage.text : 'Нет сообщений'}
                    </p>
                </div>
            </div>
        </div>
    `).join('');
}

function filterChats() {
    const search = document.getElementById('searchChats').value.toLowerCase();
    const items = document.querySelectorAll('.chat-item');
    
    items.forEach(item => {
        const name = item.querySelector('h3').textContent.toLowerCase();
        item.style.display = name.includes(search) ? 'block' : 'none';
    });
}

async function selectChat(chatId) {
    const chat = state.chats.find(c => c.id === chatId);
    if (!chat) return;
    
    state.currentChat = chat;
    
    // Обновляем UI
    document.getElementById('emptyState').classList.add('hidden');
    document.getElementById('activeChat').classList.remove('hidden');
    document.getElementById('chatName').textContent = chat.name;
    document.getElementById('chatAvatar').textContent = getInitials(chat.name);
    document.getElementById('chatAvatar').className = `w-10 h-10 bg-gradient-to-br ${generateColor(chat.name)} rounded-full flex items-center justify-center font-semibold`;
    
    // Обновляем выделение в списке
    document.querySelectorAll('.chat-item').forEach(item => {
        item.classList.toggle('bg-slate-700', parseInt(item.dataset.chatId) === chatId);
    });
    
    // Закрываем сайдбар на мобильных
    if (window.innerWidth < 1024) {
        toggleSidebar();
    }
    
    // Загружаем сообщения
    await loadMessages(chatId);
}

async function loadMessages(chatId) {
    try {
        const data = await apiRequest(`/chats/${chatId}/messages`);
        state.messages = data.messages || [];
        renderMessages();
    } catch (error) {
        showNotification('Ошибка загрузки сообщений', 'error');
    }
}

function renderMessages() {
    const container = document.getElementById('messagesArea');
    
    if (state.messages.length === 0) {
        container.innerHTML = `
            <div class="flex items-center justify-center h-full text-slate-500">
                <div class="text-center">
                    <i class="fas fa-comment-dots text-4xl mb-2"></i>
                    <p>Нет сообщений</p>
                    <p class="text-sm">Начните общение!</p>
                </div>
            </div>
        `;
        return;
    }
    
    // Группировка по дням
    const groups = {};
    state.messages.forEach(msg => {
        const date = new Date(msg.created_at).toDateString();
        if (!groups[date]) groups[date] = [];
        groups[date].push(msg);
    });
    
    let html = '';
    
    for (const [date, messages] of Object.entries(groups)) {
        html += `
            <div class="flex items-center gap-4 my-4">
                <div class="flex-1 h-px bg-slate-700"></div>
                <span class="text-xs text-slate-500 font-medium">${formatDate(date)}</span>
                <div class="flex-1 h-px bg-slate-700"></div>
            </div>
        `;
        
        messages.forEach(msg => {
            const isOwn = msg.isOwn || msg.user_id === state.user?.id;
            html += renderMessage(msg, isOwn);
        });
    }
    
    container.innerHTML = html;
    container.scrollTop = container.scrollHeight;
}

function renderMessage(msg, isOwn) {
    return `
        <div class="flex ${isOwn ? 'justify-end' : 'justify-start'} fade-in" data-message-id="${msg.id}">
            <div class="message-bubble ${isOwn ? 'bg-blue-600' : 'bg-slate-700'} rounded-2xl px-4 py-2.5 ${isOwn ? 'rounded-br-md' : 'rounded-bl-md'}">
                ${!isOwn ? `<p class="text-xs text-blue-400 font-medium mb-1">${msg.user_name || 'User'}</p>` : ''}
                <p class="break-words">${msg.text}</p>
                <div class="flex items-center justify-end gap-2 mt-1">
                    ${msg.edited ? '<span class="text-xs text-slate-400">изменено</span>' : ''}
                    <span class="text-xs ${isOwn ? 'text-blue-200' : 'text-slate-400'}">${formatTime(msg.created_at)}</span>
                    ${isOwn ? `
                        <div class="flex gap-1 ml-1">
                            <button onclick="showEditMessageModal(${msg.id})" class="text-xs hover:text-white transition-colors opacity-60 hover:opacity-100">
                                <i class="fas fa-edit"></i>
                            </button>
                            <button onclick="confirmDeleteMessage(${msg.id})" class="text-xs hover:text-red-400 transition-colors opacity-60 hover:opacity-100">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    ` : ''}
                </div>
            </div>
        </div>
    `;
}

function addMessageToUI(message) {
    const container = document.getElementById('messagesArea');
    const isOwn = message.user_id === state.user?.id;
    
    // Проверяем, нужно ли добавить разделитель даты
    const lastMsg = state.messages[state.messages.length - 1];
    if (!lastMsg || new Date(lastMsg.created_at).toDateString() !== new Date(message.created_at).toDateString()) {
        container.insertAdjacentHTML('beforeend', `
            <div class="flex items-center gap-4 my-4">
                <div class="flex-1 h-px bg-slate-700"></div>
                <span class="text-xs text-slate-500 font-medium">${formatDate(message.created_at)}</span>
                <div class="flex-1 h-px bg-slate-700"></div>
            </div>
        `);
    }
    
    container.insertAdjacentHTML('beforeend', renderMessage(message, isOwn));
    container.scrollTop = container.scrollHeight;
    
    state.messages.push(message);
}

function updateMessageInUI(message) {
    const msgEl = document.querySelector(`[data-message-id="${message.id}"]`);
    if (msgEl) {
        const isOwn = message.user_id === state.user?.id;
        msgEl.outerHTML = renderMessage(message, isOwn);
    }
    
    const idx = state.messages.findIndex(m => m.id === message.id);
    if (idx !== -1) {
        state.messages[idx] = message;
    }
}

function removeMessageFromUI(messageId) {
    const msgEl = document.querySelector(`[data-message-id="${messageId}"]`);
    if (msgEl) {
        msgEl.remove();
    }
    
    state.messages = state.messages.filter(m => m.id !== messageId);
}

function updateChatLastMessage(chatId, message) {
    const chat = state.chats.find(c => c.id === chatId);
    if (chat) {
        chat.lastMessage = { text: message.text, time: message.created_at };
        renderChats();
    }
}

async function sendMessage(event) {
    event.preventDefault();
    
    const input = document.getElementById('messageInput');
    const text = input.value.trim();
    
    if (!text || !state.currentChat) return;
    
    try {
        const data = await apiRequest(`/chats/${state.currentChat.id}/messages`, {
            method: 'POST',
            body: JSON.stringify({ text })
        });
        
        input.value = '';
        
        // В демо режиме добавляем сообщение сразу
        if (state.isDemoMode) {
            addMessageToUI(data.message);
            renderChats();
            
            // Имитация ответа
            setTimeout(() => {
                const responses = [
                    'Интересно! Расскажите подробнее.',
                    'Понял вас!',
                    'Отличная идея!',
                    'Согласен с вами.',
                    'Хорошо, спасибо за сообщение!'
                ];
                const botMessage = {
                    id: Date.now(),
                    text: responses[Math.floor(Math.random() * responses.length)],
                    chat_id: state.currentChat.id,
                    user_id: 2,
                    user_name: 'Bot',
                    created_at: new Date().toISOString(),
                    isOwn: false
                };
                state.messages.push(botMessage);
                addMessageToUI(botMessage);
            }, 1000);
        }
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

// ========================================
// Модальные окна
// ========================================
function showCreateChatModal() {
    document.getElementById('createChatModal').classList.remove('hidden');
    document.getElementById('newChatName').focus();
}

function hideCreateChatModal() {
    document.getElementById('createChatModal').classList.add('hidden');
    document.getElementById('newChatName').value = '';
    document.getElementById('newChatDescription').value = '';
}

async function createChat(event) {
    event.preventDefault();
    
    const name = document.getElementById('newChatName').value.trim();
    const description = document.getElementById('newChatDescription').value.trim();
    
    if (!name) return;
    
    try {
        const data = await apiRequest('/chats', {
            method: 'POST',
            body: JSON.stringify({ name, description })
        });
        
        hideCreateChatModal();
        renderChats();
        selectChat(data.chat.id);
        showNotification('Чат создан!', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

function showEditChatModal() {
    if (!state.currentChat) return;
    
    document.getElementById('editChatName').value = state.currentChat.name;
    document.getElementById('editChatDescription').value = state.currentChat.description || '';
    document.getElementById('editChatModal').classList.remove('hidden');
}

function hideEditChatModal() {
    document.getElementById('editChatModal').classList.add('hidden');
}

async function updateChat(event) {
    event.preventDefault();
    
    const name = document.getElementById('editChatName').value.trim();
    const description = document.getElementById('editChatDescription').value.trim();
    
    if (!name || !state.currentChat) return;
    
    try {
        await apiRequest(`/chats/${state.currentChat.id}`, {
            method: 'PUT',
            body: JSON.stringify({ name, description })
        });
        
        state.currentChat.name = name;
        state.currentChat.description = description;
        
        document.getElementById('chatName').textContent = name;
        document.getElementById('chatAvatar').textContent = getInitials(name);
        
        hideEditChatModal();
        renderChats();
        showNotification('Чат обновлен!', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

let editingMessageId = null;

function showEditMessageModal(messageId) {
    const message = state.messages.find(m => m.id === messageId);
    if (!message) return;
    
    editingMessageId = messageId;
    document.getElementById('editMessageText').value = message.text;
    document.getElementById('editMessageModal').classList.remove('hidden');
}

function hideEditMessageModal() {
    document.getElementById('editMessageModal').classList.add('hidden');
    editingMessageId = null;
}

async function updateMessage(event) {
    event.preventDefault();
    
    const text = document.getElementById('editMessageText').value.trim();
    
    if (!text || !editingMessageId) return;
    
    try {
        const data = await apiRequest(`/messages/${editingMessageId}`, {
            method: 'PUT',
            body: JSON.stringify({ text })
        });
        
        if (state.isDemoMode) {
            const msg = state.messages.find(m => m.id === editingMessageId);
            if (msg) {
                msg.text = text;
                msg.edited = true;
                updateMessageInUI(msg);
            }
        }
        
        hideEditMessageModal();
        showNotification('Сообщение обновлено!', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

let confirmCallback = null;

function showConfirmModal(title, message, callback) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    document.getElementById('confirmModal').classList.remove('hidden');
    confirmCallback = callback;
    
    document.getElementById('confirmButton').onclick = () => {
        hideConfirmModal();
        if (confirmCallback) confirmCallback();
    };
}

function hideConfirmModal() {
    document.getElementById('confirmModal').classList.add('hidden');
    confirmCallback = null;
}

function confirmDeleteChat() {
    if (!state.currentChat) return;
    
    showConfirmModal(
        'Удалить чат?',
        `Чат "${state.currentChat.name}" будет удален вместе со всеми сообщениями.`,
        deleteChat
    );
}

async function deleteChat() {
    if (!state.currentChat) return;
    
    try {
        await apiRequest(`/chats/${state.currentChat.id}`, {
            method: 'DELETE'
        });
        
        state.chats = state.chats.filter(c => c.id !== state.currentChat.id);
        state.currentChat = null;
        state.messages = [];
        
        document.getElementById('emptyState').classList.remove('hidden');
        document.getElementById('activeChat').classList.add('hidden');
        
        renderChats();
        showNotification('Чат удален', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

function confirmDeleteMessage(messageId) {
    showConfirmModal(
        'Удалить сообщение?',
        'Это действие нельзя отменить.',
        () => deleteMessage(messageId)
    );
}

async function deleteMessage(messageId) {
    try {
        await apiRequest(`/messages/${messageId}`, {
            method: 'DELETE'
        });
        
        removeMessageFromUI(messageId);
        showNotification('Сообщение удалено', 'success');
    } catch (error) {
        showNotification(error.message, 'error');
    }
}

// ========================================
// UI хелперы
// ========================================
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    
    sidebar.classList.toggle('-translate-x-full');
    overlay.classList.toggle('hidden');
}

function toggleProfileMenu() {
    document.getElementById('profileMenu').classList.toggle('hidden');
}

function showChatInfo() {
    if (!state.currentChat) return;
    showNotification(`Чат: ${state.currentChat.name}\n${state.currentChat.description || 'Без описания'}`, 'info');
}

function toggleEmojiPicker() {
    const emojis = ['😀', '😂', '❤️', '👍', '🎉', '🔥', '✨', '💯'];
    const emoji = emojis[Math.floor(Math.random() * emojis.length)];
    const input = document.getElementById('messageInput');
    input.value += emoji;
    input.focus();
}

function showTypingIndicator(chatId, userName) {
    if (state.currentChat?.id !== chatId) return;
    
    const indicator = document.querySelector('.typing-indicator');
    const status = document.querySelector('.online-status');
    
    indicator?.classList.remove('hidden');
    status?.classList.add('hidden');
    
    setTimeout(() => {
        indicator?.classList.add('hidden');
        status?.classList.remove('hidden');
    }, 3000);
}

// Закрытие меню при клике вне
document.addEventListener('click', (e) => {
    const profileMenu = document.getElementById('profileMenu');
    if (!e.target.closest('[onclick="toggleProfileMenu()"]') && !e.target.closest('#profileMenu')) {
        profileMenu?.classList.add('hidden');
    }
});

// Отправка по Enter
document.getElementById('messageInput')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        document.getElementById('messageForm').dispatchEvent(new Event('submit'));
    }
});

// ========================================
// Инициализация
// ========================================
function init() {
    // Проверяем сохраненную сессию
    const token = localStorage.getItem('chat_token');
    const user = localStorage.getItem('chat_user');
    
    if (token && user) {
        state.token = token;
        state.user = JSON.parse(user);
        state.isDemoMode = token.startsWith('demo_');
        
        showChatApp();
        
        if (state.isDemoMode) {
            // Восстанавливаем демо данные
            enterDemoMode();
        } else {
            loadChats();
            connectWebSocket();
        }
    }
}

init();
