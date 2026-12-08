/**
 * Revealed server seeds. A bet can be checked once its hash is in here.
 */

const mongoose = require('mongoose');

const seedArchiveSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    serverSeed: {
      type: String,
      required: true,
    },
    serverSeedHash: {
      type: String,
      required: true,
      index: true,
    },
    finalNonce: {
      type: Number,
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model('SeedArchive', seedArchiveSchema);
