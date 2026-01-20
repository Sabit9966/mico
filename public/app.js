const socket = io();

// State
let sessions = [];
let contacts = [];
let currentMessages = []; // Store current chat messages for filtering
let newMessageCount = 0;
let notificationSound = null;

// DOM Elements
const sessionContainer = document.getElementById('session-container');
const contactTableBody = document.getElementById('contact-table-body');
const qrDisplay = document.getElementById('qr-display');

// Init
document.addEventListener('DOMContentLoaded', () => {
    fetchSessions();
    fetchContacts(); // Fetch immediately on load

    // Refresh interval
    setInterval(fetchContacts, 10000);

    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }

    // Create notification sound (optional)
    try {
        notificationSound = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBSuBzvLZiTYIGGS57OihUBELTKXh8bllHAU2jdXvzn0pBSh+zPDajzsKFGCy6OyrWBQLSKHe8sFuIwUug8zx2Ik3CBhku+zooVARDEyl4fG5ZRwFN43V785+KQUofszw2o87ChRgsujsq1gVC0ih3vLBbiMFLoHM8diJNwgYZLvs6KFQEQxMpeHxuWUcBTeN1e/OfikFKH7M8NqPOwoUYLLo7KtYFQtIod7ywW4jBS6BzPHYiTcIGGS77OihUBEMTKXh8bllHAU3jdXvzn4pBSh+zPDajzsKFGCy6OyrWBULSKHe8sFuIwUugczx2Ik3CBhku+zooVARDEyl4fG5ZRwFN43V785+KQUofszw2o87ChRgsujsq1gVC0ih3vLBbiMFLoHM8diJNwgYZLvs6KFQEQxMpeHxuWUcBTeN1e/OfikFKH7M8NqPOwoUYLLo7KtYFQtIod7ywW4jBS6BzPHYiTcIGGS77OihUBEMTKXh8bllHAU3jdXvzn4pBSh+zPDajzsKFGCy6OyrWBULSKHe8sFuIwUugczx2Ik3CBhku+zooVARDEyl4fG5ZRwFN43V785+KQUofszw2o87ChRgsujsq1gVC0ih3vLBbiMFLoHM8diJNwgYZLvs6KFQEQxMpeHxuWUcBTeN1e/OfikFKH7M8NqPOwoUYLLo7KtYFQtIod7ywW4jBS6BzPHYiTcIGGS77OihUBEMTKXh8bllHAU3jdXvzn4pBSh+zPDajzsKFGCy6OyrWBULSKHe8sFuIwUugczx2Ik3CBhku+zooVARDEyl4fG5ZRwFN43V785+KQUofszw2o87ChRgsujsq1gVC0ih3vLBbiMFLoHM8diJNwgYZLvs6KFQEQxMpeHxuWUcBTeN1e/OfikFKH7M8NqPOwoUYLLo7KtYFQtIod7ywW4jBS6BzPHYiTcIGGS77OihUBEMTKXh8bllHAU3jdXvzn4pBSh+zPDajzsKFGCy6OyrWBULSKHe8sFuIwUugczx2Ik3CBhku+zooVARDEyl4fG5ZRwFN43V785+KQUofszw');
    } catch (e) {
        console.log('Audio not supported');
    }
});

// Navigation
function showSection(id) {
    document.querySelectorAll('.section').forEach(s => s.style.display = 'none');
    document.querySelector('.menu-item.active').classList.remove('active');

    document.getElementById(id).style.display = 'block';
    event.target.classList.add('active');
}

// API Calls
async function fetchSessions() {
    const res = await fetch('/api/sessions');
    sessions = await res.json();
    renderSessions();
}

async function fetchContacts() {
    const res = await fetch('/api/contacts');
    contacts = await res.json();
    renderContacts();
}

async function createSession() {
    const id = document.getElementById('new-session-id').value;
    if (!id) return alert('Enter Session ID');

    await fetch('/api/sessions/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: id })
    });
    alert('Session Initialization Started');
}

async function sendBulkMessages() {
    const sessionId = document.getElementById('bulk-session-select').value;
    const targets = document.getElementById('bulk-targets').value.split(',').map(t => t.trim()).filter(t => t);
    const text = document.getElementById('bulk-message').value;

    if (!sessionId) return alert('Please select a session');
    if (targets.length === 0) return alert('Please enter target numbers');
    if (!text) return alert('Please enter a message');

    try {
        const res = await fetch('/api/messages/bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, targets, text })
        });
        const data = await res.json();
        alert(data.message || 'Messages Queued!');
        document.getElementById('bulk-targets').value = '';
        document.getElementById('bulk-message').value = '';
    } catch (e) {
        alert('Error sending messages: ' + e.message);
    }
}

async function logoutSession(sessionId) {
    if (!confirm(`Are you sure you want to stop session "${sessionId}"?`)) return;

    try {
        await fetch('/api/sessions/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId })
        });
        alert('Session Logout Initiated');
        fetchSessions();
    } catch (e) {
        console.log('Logout error', e);
    }
}

async function hardDeleteSession(sessionId) {
    if (!confirm(`CRITICAL: This will PERMANENTLY delete all data for "${sessionId}". Continue?`)) return;

    try {
        await fetch('/api/sessions/hard-delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId })
        });
        alert('Session Deleted Permanently');
        fetchSessions();
    } catch (e) {
        alert('Error deleting session: ' + e.message);
    }
}

// Rendering
function renderSessions() {
    const select = document.getElementById('bulk-session-select');
    // Save current selection
    const currentVal = select.value;

    // Reset options but keep placeholder
    select.innerHTML = '<option value="">-- Select Session --</option>';

    sessionContainer.innerHTML = sessions.map(s => {
        // Add to dropdown
        const opt = document.createElement('option');
        opt.value = s.sessionId;
        opt.innerText = `${s.sessionId} (${s.phoneNumber || 'N/A'})`;
        select.appendChild(opt);

        return `
        <div class="card">
            <h3>${s.sessionId}</h3>
            <p>Phone: ${s.phoneNumber || 'N/A'}</p>
            <p>Status: <span style="color: ${getStatusColor(s.status)}">${s.status}</span></p>
            <div class="actions" style="margin-top: 15px; display: flex; gap: 10px;">
                <button class="secondary" onclick="logoutSession('${s.sessionId}')" style="border-color: #ffaa00; color: #ffaa00; flex: 1;">LOGOUT</button>
                <button class="secondary" onclick="hardDeleteSession('${s.sessionId}')" style="border-color: #ff0055; color: #ff0055; flex: 1;">DELETE</button>
            </div>
        </div>
    `}).join('');

    // Restore selection if still exists
    select.value = currentVal;
}

function renderContacts() {
    contactTableBody.innerHTML = contacts.map(c => `
        <tr>
            <td>${c.pushName || 'Unknown'}</td>
            <td>${c.remoteJid.split('@')[0]}</td>
            <td>${new Date(c.lastMessageAt).toLocaleString()}</td>
            <td>
                <button class="secondary" onclick="openChat('${c.remoteJid}', '${c.tenantSessionId}')">Chat</button>
                <button class="secondary" onclick="openGallery('${c.remoteJid}', '${c.tenantSessionId}')">Gallery</button>
            </td>
        </tr>
    `).join('');
}

// Modals
async function openChat(jid, sessionId) {
    const res = await fetch(`/api/messages?contactId=${jid}&sessionId=${sessionId}`);
    currentMessages = await res.json(); // Store for filtering

    // Reset search
    document.getElementById('chat-search').value = '';

    renderChatMessages(currentMessages);
    document.getElementById('chat-modal').style.display = 'block';
}

function renderChatMessages(msgs) {
    const chatWindow = document.getElementById('chat-window');
    chatWindow.innerHTML = msgs.map(m => `
        <div class="msg ${m.fromMe ? 'from-me' : ''}">
            <span class="meta">${new Date(m.timestamp).toLocaleString()}</span>
            <div>${m.content}</div>
            ${m.mediaUrl ? renderMedia(m.mediaUrl, m.type, true) : ''}
        </div>
    `).join('');

    // Auto-scroll to bottom
    chatWindow.scrollTop = chatWindow.scrollHeight;
}

function filterMessages() {
    const query = document.getElementById('chat-search').value.toLowerCase();
    const filtered = currentMessages.filter(m =>
        (m.content && m.content.toLowerCase().includes(query)) ||
        (m.mediaUrl && 'media'.includes(query))
    );
    renderChatMessages(filtered);
}

async function openGallery(jid, sessionId) {
    const res = await fetch(`/api/messages?contactId=${jid}&sessionId=${sessionId}&type=media`);
    const msgs = await res.json();

    const galleryGrid = document.getElementById('gallery-grid');
    if (msgs.length === 0) {
        galleryGrid.innerHTML = '<p>No media found for this contact.</p>';
    } else {
        galleryGrid.innerHTML = msgs.map(m => `
            <div class="gallery-item">
                <div onclick="openLightbox('${m.mediaUrl}', '${m.type}')" style="cursor:pointer">
                    ${renderMedia(m.mediaUrl, m.type, false)}
                </div>
            </div>
        `).join('');
    }

    document.getElementById('gallery-modal').style.display = 'block';
}

function renderMedia(url, type, clickable = false) {
    if (type === 'imageMessage') return `<img src="${url}" loading="lazy" ${clickable ? `onclick="openLightbox('${url}', 'imageMessage')"` : ''} style="${clickable ? 'cursor:pointer' : ''}" />`;
    if (type === 'videoMessage') return `<video src="${url}" controls></video>`;
    return `<a href="${url}" target="_blank">Download File</a>`;
}

function openLightbox(url, type) {
    const modal = document.getElementById('lightbox-modal');
    const img = document.getElementById('lightbox-img');
    const vid = document.getElementById('lightbox-video');

    img.style.display = 'none';
    vid.style.display = 'none';
    vid.pause();

    if (type === 'imageMessage') {
        img.src = url;
        img.style.display = 'block';
    } else if (type === 'videoMessage') {
        vid.src = url;
        vid.style.display = 'block';
    } else {
        window.open(url, '_blank');
        return;
    }

    modal.style.display = 'flex';
}

function closeModal(id) {
    document.getElementById(id).style.display = 'none';
}

function getStatusColor(status) {
    return status === 'CONNECTED' ? '#00ff88' : '#ff0055';
}

// Socket IO
socket.on('qr', ({ sessionId, qr }) => {
    // Handle QR display logic if needed
    console.log('QR Received', qr);
    qrDisplay.innerText = "Check console for QR or use terminal";
});

socket.on('status', () => {
    fetchSessions();
});

// NEW MESSAGE NOTIFICATION HANDLER
socket.on('new-message', (data) => {
    console.log('🔔 New Message Received:', data);

    // Increment counter
    newMessageCount++;

    // Show toast notification
    showToast(data);

    // Desktop notification
    showDesktopNotification(data);

    // Play sound (if available)
    if (notificationSound) {
        notificationSound.play().catch(e => console.log('Sound play failed'));
    }

    // Refresh contacts to update last message time
    fetchContacts();
});

// TOAST NOTIFICATION SYSTEM
function showToast(data) {
    const toast = document.getElementById('notification-toast');
    const icon = data.mediaUrl ? '📎' : '💬';

    toast.innerHTML = `
        <div class="toast-content">
            <div class="toast-header">
                <span class="toast-icon">${icon}</span>
                <strong>New Message from ${data.contactName}</strong>
            </div>
            <div class="toast-body">
                <small>Session: ${data.sessionId}</small><br>
                ${data.content}
            </div>
        </div>
    `;

    toast.classList.add('show');

    // Auto-hide after 5 seconds
    setTimeout(() => {
        toast.classList.remove('show');
    }, 5000);

    // Click to dismiss
    toast.onclick = () => toast.classList.remove('show');
}

// DESKTOP NOTIFICATION
function showDesktopNotification(data) {
    if ('Notification' in window && Notification.permission === 'granted') {
        const icon = data.mediaUrl ? '📎' : '💬';
        const notification = new Notification(`${icon} New Message from ${data.contactName}`, {
            body: data.content || '[Media Message]',
            icon: data.mediaUrl || '',
            badge: '/favicon.ico',
            tag: 'whatsapp-message',
            requireInteraction: false
        });

        // Auto-close after 5 seconds
        setTimeout(() => notification.close(), 5000);

        // Click to focus window
        notification.onclick = () => {
            window.focus();
            notification.close();
        };
    }
}
