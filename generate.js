const io = require('socket.io-client');
const axios = require('axios');
const qrcode = require('qrcode-terminal');
const crypto = require('crypto');

const SERVER_URL = 'http://127.0.0.1:8080'; // Use IP to avoid localhost resolution bugs

// Generate a random session ID
const randomSuffix = crypto.randomBytes(3).toString('hex');
const sessionId = `client_${randomSuffix}`;

console.clear();
console.log('--- GENERATE NEW WHATSAPP ACCOUNT ---');
console.log(`🤖 Auto-generated Session ID: ${sessionId}`);
console.log(`Attemping to connect to Hub at ${SERVER_URL}...`);

(async () => {
    try {
        console.log('Testing HTTP connectivity...');
        await axios.get(`${SERVER_URL}/health`);
        console.log('✅ HTTP Health Check Passed!');
    } catch (err) {
        console.error(`❌ HTTP Health Check Failed: ${err.message}`);
        console.log('Make sure "npm start" is running and finished initializing.');
        process.exit(1);
    }

    const socket = io(SERVER_URL, {
        reconnection: true,
        reconnectionAttempts: 5,
        timeout: 10000,
        transports: ['websocket', 'polling']
    });

    socket.on('connect', async () => {
        console.log('✅ Connected to Backend Hub!');

        try {
            await axios.post(`${SERVER_URL}/api/sessions/create`, { sessionId });
            console.log(`🚀 Initializing "${sessionId}"... Please wait for QR code.`);
        } catch (err) {
            console.error('❌ Error creating session:', err.response?.data?.error || err.message);
            process.exit(1);
        }
    });

    socket.on('qr', (data) => {
        if (data.sessionId === sessionId) {
            console.clear();
            console.log(`\n--- SCAN THIS QR FOR "${sessionId.toUpperCase()}" ---`);
            qrcode.generate(data.qr, { small: true });
            console.log('\nWaiting for your phone to scan...');
        }
    });

    socket.on('status', (data) => {
        if (data.sessionId === sessionId && data.status === 'CONNECTED') {
            console.clear();
            console.log('\n' + '='.repeat(40));
            console.log('🎉 SUCCESS: ACCOUNT CONNECTED!');
            console.log(`Session "${sessionId}" is now rock-solid.`);
            console.log('='.repeat(40) + '\n');
            setTimeout(() => process.exit(0), 3000);
        }
    });

    socket.on('connect_error', (error) => {
        console.error(`\n❌ Connection Error: ${error.message}`);
        console.log('Troubleshooting:');
        console.log('1. Is "npm start" running in another terminal?');
        console.log('2. Check if a firewall is blocking port 8080.');
        console.log(`3. Try visiting ${SERVER_URL}/health in your browser.`);
        process.exit(1);
    });

    socket.on('disconnect', (reason) => {
        console.log('Disconnected:', reason);
    });
})();
