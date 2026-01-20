const mongoose = require('mongoose');

const SessionKeySchema = new mongoose.Schema({
    sessionId: {
        type: String,
        required: true,
        index: true
    },
    key: { // Format: "type-id" e.g., "sender-key-1234@s.whatsapp.net-5678"
        type: String,
        required: true
    },
    value: {
        type: mongoose.Schema.Types.Mixed,
        required: true
    }
}, {
    timestamps: true
});

// Compound index for fast lookups and uniqueness
SessionKeySchema.index({ sessionId: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('SessionKey', SessionKeySchema);
