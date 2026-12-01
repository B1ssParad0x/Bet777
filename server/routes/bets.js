/**
 * Bet777 — Bet history
 * GET /api/bets
 */

const express = require('express');
const Bet = require('../models/Bet');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const filter = { userId: req.userId };
    if (req.query.gameId) filter.gameId = req.query.gameId;

    const bets = await Bet.find(filter).sort({ createdAt: -1 }).limit(limit);
    res.json({ bets });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
