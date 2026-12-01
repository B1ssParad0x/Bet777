/**
 * Bet777 — Bet model
 * Fields: userId, game, amount, multiplier, payout, won, result, createdAt
 */

const mongoose = require('mongoose');

const betSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    game: {
      type: String,
      required: true,
      index: true,
    },
    gameId: {
      type: String,
      required: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GameSession',
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    multiplier: {
      type: Number,
      default: 0,
    },
    payout: {
      type: Number,
      default: 0,
      min: 0,
    },
    won: {
      type: Boolean,
      default: false,
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model('Bet', betSchema);
