/**
 * Bet777 — Atomic balance helpers
 * Uses a single $inc that refuses the update when funds are too low.
 */

const User = require('../models/User');

async function debit(userId, amount) {
  if (amount <= 0) {
    const err = new Error('Amount must be positive');
    err.status = 400;
    throw err;
  }

  const user = await User.findOneAndUpdate(
    { _id: userId, balance: { $gte: amount } },
    { $inc: { balance: -amount } },
    { new: true }
  );

  if (!user) {
    const err = new Error('Insufficient balance');
    err.status = 400;
    throw err;
  }

  return user;
}

async function credit(userId, amount) {
  if (amount < 0) {
    const err = new Error('Credit amount cannot be negative');
    err.status = 400;
    throw err;
  }
  if (amount === 0) {
    return User.findById(userId);
  }

  return User.findByIdAndUpdate(userId, { $inc: { balance: amount } }, { new: true });
}

module.exports = { debit, credit };
