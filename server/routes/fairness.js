/**
 * Bet777 — Provably fair seeds and verification
 * GET  /api/fairness
 * GET  /api/fairness/odds
 * GET  /api/fairness/archive
 * PUT  /api/fairness/client-seed   { clientSeed }
 * POST /api/fairness/rotate
 * POST /api/fairness/verify        { serverSeed, clientSeed, nonce, gameId, amount, params, actions }
 *                                  or { betId, serverSeed }
 */

const express = require('express');
const Bet = require('../models/Bet');
const SeedArchive = require('../models/SeedArchive');
const { requireAuth } = require('../middleware/auth');
const { getPublicSeeds, setClientSeed, rotateServerSeed } = require('../fairness/seeds');
const { verifyRound } = require('../fairness/verify');
const { ALGORITHM } = require('../fairness/rng');
const { GAMES } = require('../fairness/odds');

const router = express.Router();

router.get('/odds', (req, res) => {
  res.json({ algorithm: ALGORITHM, games: GAMES });
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const seeds = await getPublicSeeds(req.userId);
    res.json({ algorithm: ALGORITHM, ...seeds });
  } catch (err) {
    next(err);
  }
});

router.get('/archive', requireAuth, async (req, res, next) => {
  try {
    const seeds = await SeedArchive.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .limit(20);
    res.json({ seeds });
  } catch (err) {
    next(err);
  }
});

router.put('/client-seed', requireAuth, async (req, res, next) => {
  try {
    const seeds = await setClientSeed(req.userId, req.body.clientSeed);
    res.json({ algorithm: ALGORITHM, ...seeds });
  } catch (err) {
    next(err);
  }
});

router.post('/rotate', requireAuth, async (req, res, next) => {
  try {
    const result = await rotateServerSeed(req.userId);
    res.json({ algorithm: ALGORITHM, ...result });
  } catch (err) {
    next(err);
  }
});

router.post('/verify', async (req, res, next) => {
  try {
    let input = {
      serverSeed: req.body.serverSeed,
      clientSeed: req.body.clientSeed,
      nonce: req.body.nonce,
      gameId: req.body.gameId,
      amount: req.body.initialAmount != null ? req.body.initialAmount : req.body.amount,
      params: req.body.params || {},
      actions: req.body.actions || [],
      expected: req.body.expected,
    };

    if (req.body.betId) {
      const bet = await Bet.findById(req.body.betId);
      if (!bet) return res.status(404).json({ error: 'Bet not found' });
      input = {
        serverSeed: req.body.serverSeed,
        clientSeed: bet.fairness.clientSeed,
        nonce: bet.fairness.nonce,
        gameId: bet.gameId,
        amount: bet.initialAmount || bet.amount,
        params: bet.params || {},
        actions: bet.actions || [],
        expected: {
          serverSeedHash: bet.fairness.serverSeedHash,
          multiplier: bet.multiplier,
          payout: bet.payout,
          won: bet.won,
        },
      };
    }

    if (!input.serverSeed) {
      return res.status(400).json({ error: 'serverSeed is required' });
    }

    res.json(verifyRound(input));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
