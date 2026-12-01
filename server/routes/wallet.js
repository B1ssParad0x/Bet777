/**
 * Bet777 — Wallet routes
 * GET  /api/wallet
 * POST /api/wallet/claim
 * POST /api/wallet/deposit   { amount }  (play-money)
 * POST /api/wallet/withdraw  { amount }  (play-money)
 * GET  /api/wallet/transactions
 */

const express = require('express');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const { requireAuth } = require('../middleware/auth');
const { credit, debit } = require('../utils/balance');

const router = express.Router();
const DAY_MS = 24 * 60 * 60 * 1000;

router.use(requireAuth);

router.get('/', async (req, res) => {
  res.json({ balance: req.user.balance, lastClaimAt: req.user.lastClaimAt });
});

router.post('/claim', async (req, res, next) => {
  try {
    const amount = Number(process.env.DAILY_CLAIM_AMOUNT || 1000);
    const now = new Date();

    if (req.user.lastClaimAt && now - req.user.lastClaimAt < DAY_MS) {
      const nextClaimAt = new Date(req.user.lastClaimAt.getTime() + DAY_MS);
      return res.status(429).json({
        error: 'Daily claim already used',
        nextClaimAt,
      });
    }

    const user = await User.findOneAndUpdate(
      {
        _id: req.userId,
        $or: [
          { lastClaimAt: null },
          { lastClaimAt: { $lte: new Date(now.getTime() - DAY_MS) } },
        ],
      },
      {
        $inc: { balance: amount },
        $set: { lastClaimAt: now },
      },
      { new: true }
    );

    if (!user) {
      return res.status(429).json({ error: 'Daily claim already used' });
    }

    await Transaction.create({
      userId: user._id,
      type: 'claim',
      amount,
      balanceAfter: user.balance,
      note: 'Daily free coins',
    });

    res.json({ balance: user.balance, claimed: amount, lastClaimAt: user.lastClaimAt });
  } catch (err) {
    next(err);
  }
});

router.post('/deposit', async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0 || amount > 100000) {
      return res.status(400).json({ error: 'Invalid deposit amount' });
    }

    const user = await credit(req.userId, amount);
    await Transaction.create({
      userId: req.userId,
      type: 'deposit',
      amount,
      balanceAfter: user.balance,
      note: 'Play-money deposit',
    });

    res.json({ balance: user.balance });
  } catch (err) {
    next(err);
  }
});

router.post('/withdraw', async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid withdraw amount' });
    }

    const user = await debit(req.userId, amount);
    await Transaction.create({
      userId: req.userId,
      type: 'withdraw',
      amount: -amount,
      balanceAfter: user.balance,
      note: 'Play-money withdraw',
    });

    res.json({ balance: user.balance });
  } catch (err) {
    next(err);
  }
});

router.get('/transactions', async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const txs = await Transaction.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .limit(limit);
    res.json({ transactions: txs });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
