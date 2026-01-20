const mongoose = require('mongoose');
const Session = require('./models/Session');
const Contact = require('./models/Contact');
const Message = require('./models/Message');
require('dotenv').config();

const cleanDB = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('--- CONNECTED TO MONGODB ---');

        await Session.deleteMany({});
        console.log('--- DELETED ALL SESSIONS ---');

        await Contact.deleteMany({});
        console.log('--- DELETED ALL CONTACTS ---');

        // Optional: clear messages too if you want a TRULY fresh start
        // await Message.deleteMany({});
        // console.log('--- DELETED ALL MESSAGES ---');

        console.log('--- DB CLEANUP COMPLETE. YOU CAN NOW RESTART THE SERVER ---');
        process.exit(0);
    } catch (err) {
        console.error('Error cleaning DB:', err.message);
        process.exit(1);
    }
};

cleanDB();
