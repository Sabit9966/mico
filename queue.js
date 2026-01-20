const { agenda } = require('./database');
const manager = require('./manager');

// Define Jobs
agenda.define('send-message', async (job) => {
    const { sessionId, to, text } = job.attrs.data;

    const instance = manager.sessions.get(sessionId);
    if (!instance || !instance.sock) {
        throw new Error(`Session ${sessionId} is not active or connected`);
    }

    console.log(`[QUEUE] Dispatching message to ${to} via ${sessionId}`);
    await instance.sock.sendMessage(to, { text });
});

console.log('--- MESSAGING QUEUES DEFINED & CONNECTED ---');

module.exports = agenda;
