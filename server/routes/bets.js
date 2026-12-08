/**
 * Bet777 — Bet history
 * GET /api/bets
 * GET /api/bets/:betId
 *
 * Revealed server seeds are attached when the player has rotated that seed.
 */

const express = require('express');
const Bet = require('../models/Bet');
const SeedArchive = require('../models/SeedArchive');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

async function withRevealedSeeds(userId, bets) {
  const hashes = [...new Set(bets.map((bet) => bet.fairness && bet.fairness.serverSeedHash).filter(Boolean))];
  const archived = hashes.length
    ? await SeedArchive.find({ userId, serverSeedHash: { $in: hashes } })
    : [];
  const byHash = new Map(archived.map((row) => [row.serverSeedHash, row.serverSeed]));

  return bets.map((bet) => {
    const obj = bet.toObject();
    const seed = obj.fairness && byHash.get(obj.fairness.serverSeedHash);
    if (seed) obj.fairness.serverSeed = seed;
    return obj;
  });
}

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const filter = { userId: req.userId };
    if (req.query.gameId) filter.gameId = req.query.gameId;

    const bets = await Bet.find(filter).sort({ createdAt: -1 }).limit(limit);
    res.json({ bets: await withRevealedSeeds(req.userId, bets) });
  } catch (err) {
    next(err);
  }
});

router.get('/:betId', requireAuth, async (req, res, next) => {
  try {
    const bet = await Bet.findOne({ _id: req.params.betId, userId: req.userId });
    if (!bet) return res.status(404).json({ error: 'Bet not found' });
    const [withSeed] = await withRevealedSeeds(req.userId, [bet]);
    res.json({ bet: withSeed });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
