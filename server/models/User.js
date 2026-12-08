/**
 * Bet777 — User model
 * Fields: username, passwordHash, balance, lastClaimAt, avatar, createdAt
 */

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    balance: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    lastClaimAt: {
      type: Date,
      default: null,
    },
    avatar: {
      type: String,
      default: '',
      maxlength: 500,
    },
    favoriteGame: {
      type: String,
      default: '',
    },
    clientSeed: {
      type: String,
      default: '',
    },
    serverSeed: {
      type: String,
      default: '',
      select: false,
    },
    serverSeedHash: {
      type: String,
      default: '',
    },
    nonce: {
      type: Number,
      default: 0,
    },
    previousServerSeed: {
      type: String,
      default: '',
    },
    previousServerSeedHash: {
      type: String,
      default: '',
    },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    username: this.username,
    balance: this.balance,
    lastClaimAt: this.lastClaimAt,
    avatar: this.avatar,
    favoriteGame: this.favoriteGame,
    clientSeed: this.clientSeed,
    serverSeedHash: this.serverSeedHash,
    nonce: this.nonce,
    previousServerSeed: this.previousServerSeed,
    previousServerSeedHash: this.previousServerSeedHash,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
