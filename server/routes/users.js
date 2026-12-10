/**
 * Bet777 — User profile
 * PUT /api/users/me  { username, avatar, favoriteGame }
 * GET /api/users/me/stats
 */

const express = require('express');
const User = require('../models/User');
const Bet = require('../models/Bet');
const GameSession = require('../models/GameSession');
const Transaction = require('../models/Transaction');
const SeedArchive = require('../models/SeedArchive');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.put('/me', requireAuth, async (req, res, next) => {
  try {
    const updates = {};

    if (req.body.username != null) {
      const username = String(req.body.username).trim();
      if (username.length < 3 || username.length > 24) {
        return res.status(400).json({ error: 'Username must be 3-24 characters' });
      }
      const taken = await User.findOne({ username, _id: { $ne: req.userId } });
      if (taken) return res.status(409).json({ error: 'Username already taken' });
      updates.username = username;
    }

    if (req.body.avatar != null) {
      updates.avatar = String(req.body.avatar).slice(0, 500);
    }

    if (req.body.favoriteGame != null) {
      updates.favoriteGame = String(req.body.favoriteGame).slice(0, 64);
    }

    const user = await User.findByIdAndUpdate(req.userId, updates, { new: true });
    res.json({ user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

router.get('/me/stats', requireAuth, async (req, res, next) => {
  try {
    const bets = await Bet.find({ userId: req.userId });
    const wins = bets.filter((b) => b.won).length;
    const losses = bets.length - wins;
    const wagered = bets.reduce((s, b) => s + b.amount, 0);
    const paid = bets.reduce((s, b) => s + b.payout, 0);

    const byGame = {};
    for (const b of bets) {
      byGame[b.gameId] = byGame[b.gameId] || { gameId: b.gameId, plays: 0, wins: 0 };
      byGame[b.gameId].plays += 1;
      if (b.won) byGame[b.gameId].wins += 1;
    }

    res.json({
      stats: {
        totalBets: bets.length,
        wins,
        losses,
        wagered,
        paid,
        net: paid - wagered,
        byGame: Object.values(byGame),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/me', requireAuth, async (req, res, next) => {
  try {
    await Promise.all([
      Bet.deleteMany({ userId: req.userId }),
      GameSession.deleteMany({ userId: req.userId }),
      Transaction.deleteMany({ userId: req.userId }),
      SeedArchive.deleteMany({ userId: req.userId }),
      User.deleteOne({ _id: req.userId }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
