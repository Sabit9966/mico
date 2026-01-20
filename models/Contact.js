const mongoose = require('mongoose');

const ContactSchema = new mongoose.Schema({
    remoteJid: {
        type: String,
        required: true,
        index: true
    },
    pushName: {
        type: String,
        default: 'Unknown'
    },
    notifyName: {
        type: String,
        default: ''
    },
    profilePicUrl: {
        type: String,
        default: null
    },
    tenantSessionId: { // Links contact to a specific bot session
        type: String,
        required: true,
        index: true
    },
    lastMessageAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Compound index to ensure a contact is unique per bot session
ContactSchema.index({ remoteJid: 1, tenantSessionId: 1 }, { unique: true });

module.exports = mongoose.model('Contact', ContactSchema);
