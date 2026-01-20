require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

// Import models
const Message = require('./models/Message');
const Contact = require('./models/Contact');

const CONTACT_ID = '252672976359499@lid';
const OUTPUT_FILE = 'sakshi_conversation.txt';

async function exportConversation() {
    try {
        // Connect to MongoDB
        const mongoUri = process.env.MONGODB_URI;
        if (!mongoUri) {
            console.error('MONGODB_URI not found in .env');
            process.exit(1);
        }

        await mongoose.connect(mongoUri);
        console.log('✅ Connected to MongoDB');

        // Find contact info
        const contact = await Contact.findOne({ remoteJid: CONTACT_ID });
        if (!contact) {
            console.log('❌ Contact not found in database');
            process.exit(1);
        }

        console.log(`\n📱 Contact Found:`);
        console.log(`   Name: ${contact.pushName || contact.notifyName || 'Unknown'}`);
        console.log(`   ID: ${contact.remoteJid}`);
        console.log(`   Session: ${contact.tenantSessionId}`);
        console.log(`   Last Message: ${contact.lastMessageAt}`);

        // Fetch all messages for this contact
        const messages = await Message.find({ remoteJid: CONTACT_ID })
            .sort({ timestamp: 1 }) // Sort by oldest first
            .lean();

        console.log(`\n💬 Total Messages: ${messages.length}`);

        if (messages.length === 0) {
            console.log('❌ No messages found for this contact');
            process.exit(0);
        }

        // Format conversation
        let conversationText = '';
        conversationText += '═══════════════════════════════════════════════════════════\n';
        conversationText += `         COMPLETE CONVERSATION EXPORT\n`;
        conversationText += '═══════════════════════════════════════════════════════════\n\n';
        conversationText += `Contact Name: ${contact.pushName || contact.notifyName || 'Unknown'}\n`;
        conversationText += `Contact ID: ${contact.remoteJid}\n`;
        conversationText += `Total Messages: ${messages.length}\n`;
        conversationText += `Export Date: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n`;
        conversationText += '\n═══════════════════════════════════════════════════════════\n\n';

        // Add each message
        messages.forEach((msg, index) => {
            const timestamp = new Date(msg.timestamp).toLocaleString('en-IN', {
                timeZone: 'Asia/Kolkata',
                dateStyle: 'medium',
                timeStyle: 'short'
            });

            const sender = msg.fromMe ? 'YOU' : contact.pushName || 'SAKSHI';
            const messageType = msg.type.toUpperCase();

            conversationText += `[${index + 1}] ${timestamp}\n`;
            conversationText += `${sender}: `;

            if (msg.type === 'conversation' || msg.type === 'extendedTextMessage') {
                conversationText += msg.content || '[No text content]';
            } else if (msg.type === 'imageMessage') {
                conversationText += `📷 [IMAGE]`;
                if (msg.content) conversationText += ` - Caption: ${msg.content}`;
                if (msg.mediaUrl) conversationText += `\n   URL: ${msg.mediaUrl}`;
            } else if (msg.type === 'videoMessage') {
                conversationText += `🎥 [VIDEO]`;
                if (msg.content) conversationText += ` - Caption: ${msg.content}`;
                if (msg.mediaUrl) conversationText += `\n   URL: ${msg.mediaUrl}`;
            } else if (msg.type === 'audioMessage') {
                conversationText += `🎵 [AUDIO]`;
                if (msg.mediaUrl) conversationText += `\n   URL: ${msg.mediaUrl}`;
            } else if (msg.type === 'documentMessage') {
                conversationText += `📄 [DOCUMENT]`;
                if (msg.content) conversationText += ` - ${msg.content}`;
                if (msg.mediaUrl) conversationText += `\n   URL: ${msg.mediaUrl}`;
            } else if (msg.type === 'stickerMessage') {
                conversationText += `😀 [STICKER]`;
                if (msg.mediaUrl) conversationText += `\n   URL: ${msg.mediaUrl}`;
            } else {
                conversationText += `[${messageType}]`;
                if (msg.content) conversationText += ` - ${msg.content}`;
                if (msg.mediaUrl) conversationText += `\n   URL: ${msg.mediaUrl}`;
            }

            if (msg.isViewOnce) {
                conversationText += ` 👁️ [VIEW ONCE]`;
            }

            conversationText += '\n\n';
        });

        conversationText += '═══════════════════════════════════════════════════════════\n';
        conversationText += `                    END OF CONVERSATION\n`;
        conversationText += '═══════════════════════════════════════════════════════════\n';

        // Save to file
        fs.writeFileSync(OUTPUT_FILE, conversationText, 'utf8');
        console.log(`\n✅ Conversation exported to: ${path.resolve(OUTPUT_FILE)}`);

        // Also create JSON export
        const jsonOutput = {
            contact: {
                name: contact.pushName || contact.notifyName || 'Unknown',
                remoteJid: contact.remoteJid,
                tenantSessionId: contact.tenantSessionId,
                profilePicUrl: contact.profilePicUrl,
                lastMessageAt: contact.lastMessageAt
            },
            messages: messages,
            totalMessages: messages.length,
            exportDate: new Date().toISOString()
        };

        const jsonFile = 'sakshi_conversation.json';
        fs.writeFileSync(jsonFile, JSON.stringify(jsonOutput, null, 2), 'utf8');
        console.log(`✅ JSON export saved to: ${path.resolve(jsonFile)}`);

        // Print summary statistics
        console.log('\n📊 CONVERSATION STATISTICS:');
        const sentByYou = messages.filter(m => m.fromMe).length;
        const sentBySakshi = messages.filter(m => !m.fromMe).length;
        const mediaMessages = messages.filter(m => m.mediaUrl).length;

        console.log(`   Messages sent by YOU: ${sentByYou}`);
        console.log(`   Messages sent by SAKSHI: ${sentBySakshi}`);
        console.log(`   Media messages: ${mediaMessages}`);

        const messageTypes = {};
        messages.forEach(m => {
            messageTypes[m.type] = (messageTypes[m.type] || 0) + 1;
        });
        console.log('\n   Message types breakdown:');
        Object.entries(messageTypes).forEach(([type, count]) => {
            console.log(`      ${type}: ${count}`);
        });

        await mongoose.disconnect();
        console.log('\n✅ Disconnected from MongoDB');

    } catch (error) {
        console.error('❌ Error:', error.message);
        console.error(error.stack);
        process.exit(1);
    }
}

exportConversation();
