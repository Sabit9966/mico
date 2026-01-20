require('dotenv').config();
const mongoose = require('mongoose');
const Session = require('./models/Session');

async function cleanup() {
    console.log('Connecting to DB...');
    await mongoose.connect(process.env.MONGODB_URI);

    console.log('Searching for client_202254...');
    const target = await Session.findOne({ sessionId: 'client_202254' });
    if (target) {
        console.log('Found! Deleting...');
        await Session.deleteOne({ sessionId: 'client_202254' });
        console.log('Deleted successfully.');
    } else {
        console.log('Not found in DB.');
    }

    const all = await Session.find({}, { sessionId: 1 });
    console.log('Remaining sessions:', all.map(s => s.sessionId));

    process.exit(0);
}

cleanup().catch(err => {
    console.error(err);
    process.exit(1);
});
