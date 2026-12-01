/**
 * Bet777 — Game catalog model
 */

const mongoose = require('mongoose');

const gameSchema = new mongoose.Schema(
  {
    gameId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ['table', 'slot', 'instant'],
      required: true,
    },
    description: {
      type: String,
      default: '',
    },
    minBet: {
      type: Number,
      default: 1,
      min: 0,
    },
    maxBet: {
      type: Number,
      default: 10000,
      min: 0,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    thumbnail: {
      type: String,
      default: '',
    },
    config: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Game', gameSchema);
