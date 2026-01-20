const mongoose = require('mongoose');
const Session = require('./models/Session');
require('dotenv').config();

const mongoUri = process.env.MONGODB_URI;

const checkSessions = async () => {
    try {
        await mongoose.connect(mongoUri);
        console.log('Connected to MongoDB');

        const sessions = await Session.find({});
        console.log(`Found ${sessions.length} sessions:`);

        sessions.forEach(s => {
            console.log(`- ID: ${s.sessionId}`);
            console.log(`  Phone: ${s.phoneNumber}`);
            console.log(`  Status: ${s.status}`);
            console.log(`  Has AuthState: ${!!s.authState}`);
            if (s.authState) {
                console.log(`  Creds present: ${!!s.authState.creds}`);
            }
            console.log('-------------------------');
        });

        process.exit(0);
    } catch (err) {
        console.error('Error:', err.message);
        process.exit(1);
    }
};

checkSessions();
