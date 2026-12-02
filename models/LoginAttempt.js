const mongoose = require('mongoose');

const loginAttemptSchema = new mongoose.Schema({
    _id: { type: String },
    attempts: { type: Number, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } }
});

module.exports = mongoose.models.LoginAttempt || mongoose.model('LoginAttempt', loginAttemptSchema);