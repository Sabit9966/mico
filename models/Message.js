const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
    remoteJid: {
        type: String,
        required: true,
        index: true
    },
    fromMe: {
        type: Boolean,
        default: false
    },
    type: {
        type: String,
        required: true
    },
    content: {
        type: String,
        default: ''
    },
    mediaPath: {
        type: String,
        default: null
    },
    mediaUrl: {
        type: String,
        default: null
    },
    isViewOnce: {
        type: Boolean,
        default: false
    },
    timestamp: {
        type: Date,
        default: Date.now
    },
    metadata: {
        type: Object,
        default: {}
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Message', MessageSchema);
