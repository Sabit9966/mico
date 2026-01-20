require('dotenv').config();
const mongoose = require('mongoose');
const Session = require('./models/Session');

async function cleanup() {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected.');

        console.log('Attempting to delete client_202254...');
        const result = await Session.deleteOne({ sessionId: 'client_202254' });
        console.log('Delete result:', result);

        if (result.deletedCount > 0) {
            console.log('SUCCESS: client_202254 was deleted from DB.');
        } else {
            console.log('INFO: client_202254 was not found in DB.');
        }

        console.log('Disconnecting...');
        await mongoose.disconnect();
        console.log('Done.');
        process.exit(0);
    } catch (err) {
        console.error('ERROR:', err);
        process.exit(1);
    }
}

cleanup();
