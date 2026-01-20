require('dotenv').config();
const mongoose = require('mongoose');
const Agenda = require('agenda');

const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
    console.error('[DATABASE] CRITICAL: MONGODB_URI is not defined in .env!');
    process.exit(1);
}

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(mongoUri);
        console.log(`--- DATABASE ONLINE: ${conn.connection.host} ---`);
    } catch (error) {
        console.error(`--- DATABASE ERROR: ${error.message} ---`);
        process.exit(1);
    }
};

const agenda = new Agenda({ db: { address: mongoUri, collection: 'agenda_jobs' } });

const startQueue = async () => {
    try {
        await agenda.start();
        console.log('--- QUEUE ENGINE (AGENDA) ONLINE ---');
    } catch (e) {
        console.error('--- QUEUE ENGINE ERROR ---', e.message);
    }
};

module.exports = { connectDB, agenda, startQueue };
