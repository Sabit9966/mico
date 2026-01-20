require('dotenv').config();
const mongoose = require('mongoose');

// Import models
const Contact = require('./models/Contact');

async function findContact() {
    try {
        const mongoUri = process.env.MONGODB_URI;
        await mongoose.connect(mongoUri);
        console.log('✅ Connected to MongoDB\n');

        // Search for contacts containing "sakshi" or the number
        const searchPatterns = [
            { remoteJid: /252672976359499/i },
            { pushName: /sakshi/i },
            { notifyName: /sakshi/i }
        ];

        console.log('🔍 Searching for contact with patterns...\n');

        for (const pattern of searchPatterns) {
            const contacts = await Contact.find(pattern).lean();
            if (contacts.length > 0) {
                console.log(`Found ${contacts.length} contact(s) matching pattern:`, pattern);
                contacts.forEach((c, i) => {
                    console.log(`\n[${i + 1}] Contact:`);
                    console.log(`   Name: ${c.pushName || c.notifyName || 'Unknown'}`);
                    console.log(`   Remote JID: ${c.remoteJid}`);
                    console.log(`   Session: ${c.tenantSessionId}`);
                    console.log(`   Last Message: ${c.lastMessageAt}`);
                });
            }
        }

        // Also list all contacts
        console.log('\n\n📋 ALL CONTACTS IN DATABASE:');
        const allContacts = await Contact.find({}).sort({ lastMessageAt: -1 }).limit(20).lean();
        console.log(`Total contacts: ${await Contact.countDocuments({})}\n`);

        allContacts.forEach((c, i) => {
            console.log(`[${i + 1}] ${c.pushName || c.notifyName || 'Unknown'} - ${c.remoteJid}`);
        });

        await mongoose.disconnect();
        console.log('\n✅ Disconnected from MongoDB');

    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

findContact();
