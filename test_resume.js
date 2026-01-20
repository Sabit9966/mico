const manager = require('./manager');
const { connectDB } = require('./database');
const Session = require('./models/Session');

const testResume = async (sessionId) => {
    try {
        await connectDB();
        console.log(`Attempting to resume session: ${sessionId}`);

        const session = await Session.findOne({ sessionId });
        if (!session) {
            console.error('Session not found');
            process.exit(1);
        }

        console.log(`Current Status: ${session.status}`);
        console.log(`Has AuthState: ${!!session.authState}`);

        const instance = await manager.createSession(sessionId);

        instance.sock.ev.on('connection.update', (update) => {
            const { connection, lastDisconnect, qr } = update;
            if (qr) {
                console.log('--- QR GENERATED (Keys might be invalid) ---');
                process.exit(0); // If QR is generated, keys are invalid
            }
            if (connection === 'open') {
                console.log('--- SUCCESS: SESSION CONNECTED ---');
                process.exit(0);
            }
            if (connection === 'close') {
                console.log('--- CONNECTION CLOSED ---');
                console.log('Reason:', lastDisconnect?.error?.message);
            }
        });

    } catch (err) {
        console.error('Error:', err.message);
        process.exit(1);
    }
};

const sessionId = process.argv[2] || 'client_bf204f';
testResume(sessionId);
