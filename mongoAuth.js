const {
    initAuthCreds,
    BufferJSON
} = require('@whiskeysockets/baileys');
const Session = require('./models/Session');

/**
 * Custom Baileys Auth Handler using MongoDB
 * @param {string} sessionId 
 */
const useMongoAuthState = async (sessionId) => {

    const writeData = async (data, key) => {
        try {
            const query = { sessionId };
            const value = JSON.parse(JSON.stringify(data, BufferJSON.replacer));

            // ATOMIC FIX: Ensure authState is not null before nested update
            await Session.updateOne(
                { sessionId, authState: null },
                { $set: { authState: {} } }
            );

            // NESTED UPDATE: Standard Baileys key/value update
            await Session.updateOne(
                query,
                { $set: { [`authState.${key}`]: value } },
                { upsert: true }
            );
        } catch (err) {
            console.error(`[MONGO-AUTH] Write Error (${key}):`, err.message);
        }
    };

    const readData = async (key) => {
        try {
            const session = await Session.findOne({ sessionId });
            if (session?.authState?.[key]) {
                const data = JSON.stringify(session.authState[key]);
                return JSON.parse(data, BufferJSON.reviver);
            }
        } catch (err) {
            console.error('[MONGO-AUTH] Read Error:', err.message);
        }
        return null;
    };

    const removeData = async (key) => {
        try {
            const query = { sessionId };
            const update = { $unset: { [`authState.${key}`]: "" } };
            await Session.findOneAndUpdate(query, update);
        } catch (err) {
            console.error('[MONGO-AUTH] Remove Error:', err.message);
        }
    };

    // Load credentials
    let creds = await readData('creds');
    if (!creds) {
        creds = initAuthCreds();
        await writeData(creds, 'creds');
    }

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    await Promise.all(
                        ids.map(async (id) => {
                            let value = await readData(`${type}-${id}`);
                            if (type === 'app-state-sync-key' && value) {
                                value = Buffer.from(value); // Fix for some cases
                            }
                            data[id] = value;
                        })
                    );
                    return data;
                },
                set: async (data) => {
                    const tasks = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const key = `${category}-${id}`;
                            if (value) {
                                tasks.push(writeData(value, key));
                            } else {
                                tasks.push(removeData(key));
                            }
                        }
                    }
                    await Promise.all(tasks);
                }
            }
        },
        saveCreds: async () => {
            await writeData(creds, 'creds');
        }
    };
};

module.exports = useMongoAuthState;
