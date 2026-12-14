const mongoose = require('mongoose');

/** Chatbot conversations (website widget, WhatsApp via WAHA, and the HR assistant). */
const chatSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    channel: { type: String, enum: ['web', 'whatsapp', 'hr'], default: 'web' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // HR assistant sessions only
    contact: {
      name: String,
      email: String,
      phone: String,
    },
    messages: [
      {
        _id: false,
        role: { type: String, enum: ['user', 'assistant'], required: true },
        content: { type: String, required: true, maxlength: 6000 },
        at: { type: Date, default: Date.now },
      },
    ],
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

// Conversations are deleted automatically 30 days after the last message.
chatSessionSchema.index({ lastMessageAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

module.exports = mongoose.model('ChatSession', chatSessionSchema);
