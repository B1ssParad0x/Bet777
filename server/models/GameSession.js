/**
 * Bet777 — Active / completed game session
 */

const mongoose = require('mongoose');

const gameSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    gameId: {
      type: String,
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'cancelled'],
      default: 'active',
      index: true,
    },
    // Private server state (mine positions, crash point, deck, etc.)
    secret: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      select: false,
    },
    // Client-safe public state
    state: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    multiplier: {
      type: Number,
      default: 0,
    },
    payout: {
      type: Number,
      default: 0,
    },
    won: {
      type: Boolean,
      default: false,
    },
    initialAmount: {
      type: Number,
      default: 0,
    },
    fairness: {
      algorithm: { type: String, default: '' },
      serverSeedHash: { type: String, default: '' },
      clientSeed: { type: String, default: '' },
      nonce: { type: Number, default: 0 },
    },
    params: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    actions: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GameSession', gameSessionSchema);
