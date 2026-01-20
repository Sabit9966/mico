const mongoose = require('mongoose');

const SessionSchema = new mongoose.Schema({
    sessionId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    phoneNumber: {
        type: String,
        default: null
    },
    status: {
        type: String,
        enum: ['DISCONNECTED', 'CONNECTING', 'CONNECTED', 'QR_READY'],
        default: 'DISCONNECTED'
    },
    // This will store the auth keys and creds for Baileys
    authState: {
        type: Object,
        default: null
    },
    metadata: {
        type: Object,
        default: {}
    },
    managerId: {
        type: String,
        default: null
    },
    lastHeartbeat: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Session', SessionSchema);
