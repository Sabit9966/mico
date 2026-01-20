const {
    default: makeWASocket,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    initAuthCreds,
    DisconnectReason,
    isJidBroadcast,
    downloadMediaMessage
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const path = require('path');
const fs = require('fs');
const chalk = require('chalk');
const Session = require('./models/Session');
const Message = require('./models/Message');
const Contact = require('./models/Contact');
const useMongoAuthState = require('./mongoAuth');
const { uploadFromBuffer } = require('./cloudinary');

// Global cache for retry counters to prevent 515 loops
const msgRetryCounterCache = new Map();

const crypto = require('crypto');
const MANAGER_ID = crypto.randomBytes(8).toString('hex');

// Periodic cleanup for retry cache (Every 12 hours) to prevent memory leaks
setInterval(() => {
    console.log(chalk.gray('[MANAGER] Cleaning up message retry cache...'));
    msgRetryCounterCache.clear();
}, 1000 * 60 * 60 * 12);

class SessionManager {
    constructor() {
        this.sessions = new Map();
        this.io = null;
        this.heartbeats = new Map();

        // Ensure sessions directory exists
        const sessionsDir = path.join(__dirname, 'sessions');
        if (!fs.existsSync(sessionsDir)) fs.mkdirSync(sessionsDir);

        console.log(chalk.blue.bold(`[SYSTEM] Manager ID: ${MANAGER_ID} active.`));
    }

    setIO(io) {
        this.io = io;
    }

    async init() {
        console.log(chalk.yellow.bold('[MANAGER] Resuming active sessions from database...'));
        try {
            const sessions = await Session.find({ 'authState.creds': { $ne: null } });
            console.log(chalk.yellow(`[MANAGER] Found ${sessions.length} sessions with credentials to resume.`));

            for (let i = 0; i < sessions.length; i++) {
                const session = sessions[i];

                // SINGLETON CHECK: If another manager is active and was seen in last 2 mins, skip.
                const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000);
                if (session.managerId && session.managerId !== MANAGER_ID && session.lastHeartbeat > twoMinsAgo) {
                    console.log(chalk.magenta(`[MANAGER] Skipping ${session.sessionId} - already managed by ${session.managerId}`));
                    continue;
                }

                console.log(chalk.cyan(`[MANAGER] Queuing resume for: ${session.sessionId}`));

                // STAGGERED LOADING: Wait 3 seconds between each session to prevent connection bursts/conflicts
                if (i > 0) await new Promise(res => setTimeout(res, 3000));

                this.createSession(session.sessionId).catch(err => {
                    console.error(chalk.red.bold(`[MANAGER] Fatal resume error for ${session.sessionId}:`), err.message);
                });
            }
        } catch (err) {
            console.error(chalk.red.bold('[MANAGER] Error during session resumption:'), err);
        }
    }

    async createSession(sessionId) {
        // 1. Check existing state
        const existing = this.sessions.get(sessionId);

        // 2. Prevent local race conditions
        if (existing && existing.initializing) {
            console.log(chalk.yellow(`[MANAGER] Session ${sessionId} is already initializing locally. Skipping...`));
            return existing;
        }

        // 3. Global Lock: Check DB if another manager claimed it
        const dbSession = await Session.findOne({ sessionId });
        const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000);
        if (dbSession && dbSession.managerId && dbSession.managerId !== MANAGER_ID && dbSession.lastHeartbeat > twoMinsAgo) {
            console.log(chalk.magenta(`[MANAGER] CRITICAL: Session ${sessionId} is locked by another manager (${dbSession.managerId}). Aborting.`));
            return null;
        }

        // 4. Claim ownership in DB
        await Session.findOneAndUpdate({ sessionId }, {
            managerId: MANAGER_ID,
            lastHeartbeat: new Date(),
            status: 'CONNECTING'
        }, { upsert: true });

        // 5. Force cleanup if session exists locally
        if (existing && existing.sock) {
            console.log(chalk.yellow(`[MANAGER] Killing existing local socket for ${sessionId} to prevent conflict...`));
            try {
                existing.sock.ev.removeAllListeners();
                existing.sock.end(undefined);
                if (existing.sock.ws) existing.sock.ws.close();
            } catch (e) { }
        }

        // 6. Mark as initializing
        this.sessions.set(sessionId, { initializing: true, sessionId });

        console.log(chalk.cyan.bold(`[MANAGER] Creating session: ${sessionId}`));

        const { state, saveCreds } = await useMongoAuthState(sessionId);

        const sock = makeWASocket({
            // WRAP KEYS FOR PERFORMANCE & STABILITY
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: "fatal" }))
            },
            logger: pino({ level: 'silent' }), // Reduce noise
            printQRInTerminal: false,
            // STABILITY OVERHAUL v3
            browser: ["Mico Monitor", "Chrome", "121.0.6167.140"],
            markOnlineOnConnect: true,
            syncFullHistory: false,
            generateHighQualityLinkPreview: true,
            msgRetryCounterCache,
            retryRequestDelayMs: 5000,
            connectTimeoutMs: 60000,
            keepAliveIntervalMs: 30000, // Increased keep-alive
            emitOwnEvents: true,
            shouldIgnoreJid: jid => isJidBroadcast(jid)
        });

        // 7. Success logic
        const instance = { sock, sessionId, qr: null, initializing: true, restartCount: existing?.restartCount || 0 };
        this.sessions.set(sessionId, instance);

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                console.log(chalk.yellow(`[MANAGER] QR generated for ${sessionId}: ${qr.slice(0, 30)}...`));
                instance.qr = qr;
                if (this.io) this.io.emit('qr', { sessionId, qr });
                await Session.findOneAndUpdate({ sessionId }, { status: 'QR_READY', lastHeartbeat: new Date() }, { upsert: true });
            }

            if (connection === 'open') {
                instance.initializing = false; // FINALLY DONE INITIALIZING
                instance.restartCount = 0;
                const phoneNumber = sock.user?.id?.split(':')[0] || sock.user?.id || 'Unknown';
                console.log(chalk.green.bold('\n' + '═'.repeat(60)));
                console.log(chalk.green.bold(`🚀 [SUCCESS] ${sessionId.toUpperCase()} IS ONLINE (${phoneNumber})`));
                console.log(chalk.green.bold('═'.repeat(60) + '\n'));

                await Session.findOneAndUpdate({ sessionId }, {
                    status: 'CONNECTED',
                    phoneNumber: phoneNumber,
                    managerId: MANAGER_ID,
                    lastHeartbeat: new Date()
                }, { upsert: true });

                if (this.io) this.io.emit('status', { sessionId, status: 'CONNECTED', phoneNumber });

                // START HEARTBEAT
                if (this.heartbeats.has(sessionId)) clearInterval(this.heartbeats.get(sessionId));
                const interval = setInterval(async () => {
                    try {
                        await Session.updateOne({ sessionId, managerId: MANAGER_ID }, { lastHeartbeat: new Date() });
                    } catch (e) { }
                }, 30000);
                this.heartbeats.set(sessionId, interval);
            }

            if (connection === 'close') {
                // If it closed before it ever opened, it's no longer "initializing"
                instance.initializing = false;

                // Stop heartbeat on close
                if (this.heartbeats.has(sessionId)) {
                    clearInterval(this.heartbeats.get(sessionId));
                    this.heartbeats.delete(sessionId);
                }

                const statusCode = (lastDisconnect.error)?.output?.statusCode;

                // CRITICAL: Handle Conflict (440) and Precondition Required (428) specially
                // 440 means "Replaced" - another session opened elsewhere or duplicate instance
                const isConflict = statusCode === DisconnectReason.connectionReplaced || statusCode === 440;
                const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

                console.log(chalk.red(`[MANAGER] Connection closed for ${sessionId}. Status: ${statusCode}. Reconnecting: ${shouldReconnect}`));

                if (shouldReconnect) {
                    // FIX: Don't reconnect if the session was explicitly deleted or replaced
                    if (this.sessions.get(sessionId) !== instance) {
                        console.log(chalk.yellow(`[MANAGER] Avoiding ghost reconnect for ${sessionId}`));
                        return;
                    }

                    let delay = 3000;

                    if (isConflict) {
                        console.log(chalk.red.bold(`[MANAGER] ⚠️ CONFLICT DETECTED for ${sessionId}. Another session active or duplicate. Cooling down...`));
                        delay = 10000; // Long delay to let other session stabilize or die
                    } else if (statusCode === 515) {
                        console.log(chalk.yellow('[MANAGER] Hit 515 Stream Error via close event. Cooling down...'));
                        delay = 5000;
                    } else if (statusCode === 428) { // Precondition Required
                        console.log(chalk.yellow('[MANAGER] Hit 428 Precondition Required. Resetting...'));
                        delay = 5000;
                    }

                    // Prevent endless rapid loops
                    if (instance.restartCount > 5) {
                        console.log(chalk.red.bold(`[MANAGER] Too many restarts for ${sessionId}. Waiting 30s...`));
                        delay = 30000;
                        instance.restartCount = 0;
                    }
                    instance.restartCount++;

                    console.log(chalk.yellow(`[MANAGER] Reconnecting ${sessionId} in ${delay}ms...`));
                    setTimeout(() => this.createSession(sessionId), delay);
                } else {
                    console.log(chalk.red.bold(`[MANAGER] Session logged out: ${sessionId}. Cleaning up...`));
                    this.sessions.delete(sessionId);
                    await Session.findOneAndUpdate({ sessionId }, { status: 'DISCONNECTED', authState: null });
                    if (this.io) this.io.emit('status', { sessionId, status: 'DISCONNECTED' });
                }
            }
        });

        sock.ev.on('messages.upsert', async m => {
            if (m.type !== 'notify') return;
            for (const msg of m.messages) {
                if (!msg.message) continue;
                this.handleIncoming(sessionId, msg);
            }
        });

        return instance;
    }

    async deleteSession(sessionId) {
        console.log(chalk.red.bold(`[MANAGER] Deleting session: ${sessionId}`));

        // 1. Close Socket
        if (this.sessions.has(sessionId)) {
            const instance = this.sessions.get(sessionId);

            // REMOVE FROM MAP FIRST to prevent reconnection race condition
            this.sessions.delete(sessionId);

            console.log(chalk.yellow(`[MANAGER] Terminating connection for ${sessionId}...`));
            try {
                if (instance.sock) {
                    instance.sock.ev.removeAllListeners();
                    instance.sock.end(undefined);
                    if (instance.sock.ws) {
                        instance.sock.ws.close();
                    }
                }
            } catch (e) { }
        }

        // 2. Clear Auth & Data from DB
        const { removeData } = await useMongoAuthState(sessionId);
        // We might want to keep messages/contacts, but clear auth
        await Session.findOneAndUpdate({ sessionId }, {
            status: 'DISCONNECTED',
            phoneNumber: null,
            authState: null,
            managerId: null,
            lastHeartbeat: null
        });

        // Optional: Delete session document entirely if desired
        // await Session.deleteOne({ sessionId });

        if (this.io) this.io.emit('status', { sessionId, status: 'DISCONNECTED' });
        console.log(chalk.green(`[MANAGER] Session ${sessionId} deleted/reset successfully.`));
    }

    async handleIncoming(sessionId, msg) {
        try {
            const instance = this.sessions.get(sessionId);
            const sock = instance?.sock;

            const contact = msg.key.remoteJid;
            const fromMe = msg.key.fromMe || false;
            const pushName = msg.pushName || 'Unknown';
            const messageType = Object.keys(msg.message || {})[0];

            // FILTER: Skip WhatsApp Protocol Messages (not actual user content)
            const ignoredTypes = [
                'protocolMessage',        // Delete/revoke/ephemeral settings
                'reactionMessage',        // Emoji reactions
                'senderKeyDistributionMessage', // Encryption keys
                'messageContextInfo',     // Context metadata
                'keepInChatMessage',      // Keep in chat feature
                'pollUpdateMessage',      // Poll updates
                'viewOnceMessageV2',      // View once v2 wrapper
                'editedMessage'           // Message edits (handle separately if needed)
            ];

            if (ignoredTypes.includes(messageType)) {
                console.log(chalk.gray(`[FILTER] Skipping ${messageType} from ${contact}`));
                return; // Don't save these to database
            }

            // 1. Auto-Save Contact
            if (!fromMe && contact) {
                try {
                    await Contact.findOneAndUpdate(
                        { remoteJid: contact, tenantSessionId: sessionId },
                        {
                            $set: {
                                pushName: pushName,
                                lastMessageAt: new Date()
                            },
                            // Try to capture notifyName if available in some contexts, though limited in Baileys
                        },
                        { upsert: true, new: true }
                    );
                } catch (err) {
                    console.error('[CONTACT ERROR] Failed to save contact:', err.message);
                }
            }

            // Extract text content
            let content = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
            let mediaUrl = null;

            // Handle Media (Image, Video, etc.)
            const isImage = messageType === 'imageMessage';
            const isVideo = messageType === 'videoMessage';
            const isAudio = messageType === 'audioMessage';
            const isDocument = messageType === 'documentMessage';

            if (isImage || isVideo || isAudio || isDocument) {
                console.log(chalk.cyan.bold(`📎 [MEDIA] Detected ${messageType} from ${contact}. Downloading...`));
                try {
                    const buffer = await downloadMediaMessage(
                        msg,
                        'buffer',
                        {},
                        {
                            logger: pino({ level: 'silent' }),
                            // FIX: Baileys calls this with the socket instance itself
                            reuploadRequest: (s) => s.updateMediaMessage(msg)
                        }
                    );

                    if (buffer) {
                        console.log(chalk.cyan(`☁️  [CLOUDINARY] Uploading ${messageType} to Cloudinary...`));
                        const uploadResult = await uploadFromBuffer(buffer, `whatsapp/${sessionId}`);
                        mediaUrl = uploadResult.secure_url;
                        console.log(chalk.green(`✅ [CLOUDINARY] Upload Success: ${mediaUrl.slice(0, 50)}...`));
                        if (!content) content = `[${messageType}]`;
                    } else {
                        throw new Error('Download returned empty buffer');
                    }
                } catch (mediaErr) {
                    console.error(chalk.red.bold('❌ [MEDIA ERROR] Failed to process media:'), mediaErr.message);
                    // Better fallback text
                    content = content || `[Media download failed: ${mediaErr.message}]`;
                }
            }

            if (!content && !mediaUrl) {
                content = `[${messageType}]`;
            }

            const newMessage = new Message({
                remoteJid: contact,
                fromMe: fromMe,
                type: messageType,
                content: content,
                mediaUrl: mediaUrl,
                timestamp: msg.messageTimestamp ? new Date(msg.messageTimestamp * 1000) : new Date(),
                metadata: { ...msg, tenantSessionId: sessionId }
            });
            await newMessage.save();

            // HIGHLIGHT NEW MESSAGE WITH BELL NOTIFICATION
            const contactName = pushName || contact.split('@')[0];
            const preview = content.length > 50 ? content.slice(0, 50) + '...' : content;
            const icon = mediaUrl ? '📎' : '💬';

            console.log(chalk.magenta.bold('\n' + '─'.repeat(60)));
            console.log(chalk.magenta.bold(`🔔 NEW MESSAGE ${icon}`) + '\x07'); // \x07 = Bell sound
            console.log(chalk.white.bold(`From: `) + chalk.cyan(contactName));
            console.log(chalk.white.bold(`Session: `) + chalk.yellow(sessionId));
            console.log(chalk.white.bold(`Type: `) + chalk.green(messageType));
            if (content) console.log(chalk.white.bold(`Content: `) + chalk.white(preview));
            if (mediaUrl) console.log(chalk.white.bold(`Media: `) + chalk.blue(mediaUrl.slice(0, 50) + '...'));
            console.log(chalk.magenta.bold('─'.repeat(60) + '\n'));

            // Emit to frontend via Socket.IO
            if (this.io) {
                this.io.emit('new-message', {
                    sessionId,
                    contact,
                    contactName,
                    messageType,
                    content: preview,
                    mediaUrl,
                    timestamp: newMessage.timestamp
                });
            }
        } catch (e) {
            console.error(chalk.red.bold('❌ [MANAGER] Error saving message:'), e.message);
        }
    }
}

module.exports = new SessionManager();
