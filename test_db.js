require('dotenv').config();
const connectDB = require('./database');
const mongoose = require('mongoose');

async function testConnection() {
    console.log('--- ATTEMPTING CONNECTION ---');
    const uri = process.env.MONGODB_URI;
    console.log('URI Length:', uri ? uri.length : 0);

    try {
        await mongoose.connect(uri, {
            serverSelectionTimeoutMS: 5000,
        });
        console.log('--- SUCCESS: MONGODB IS PROPERLY CONNECTED ---');
        console.log('Database Name:', mongoose.connection.name);
        process.exit(0);
    } catch (err) {
        console.error('--- FAILURE: CONNECTION FAILED ---');
        console.error('Error Name:', err.name);
        console.error('Error Message:', err.message);
        if (err.message.includes('ETIMEOUT')) {
            console.log('\n[TIP] This error often means:');
            console.log('1. Your internet is blocking the connection.');
            console.log('2. Your IP is NOT whitelisted in MongoDB Atlas.');
            console.log('3. The URI has a typo.');
        }
        process.exit(1);
    }
}

testConnection();
