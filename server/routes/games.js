/**
 * Bet777 — Games routes
 * GET  /api/games
 * GET  /api/games/:gameId
 * POST /api/games/:gameId/start
 * POST /api/games/sessions/:sessionId/action
 * GET  /api/games/sessions/:sessionId
 */

const express = require('express');
const Game = require('../models/Game');
const GameSession = require('../models/GameSession');
const { requireAuth } = require('../middleware/auth');
const { startGame, applyAction } = require('../services/gameService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const filter = { enabled: true };
    if (req.query.type) filter.type = req.query.type;
    const games = await Game.find(filter).sort({ type: 1, name: 1 });
    res.json({ games });
  } catch (err) {
    next(err);
  }
});

router.get('/random', async (req, res, next) => {
  try {
    const filter = { enabled: true };
    if (req.query.type) filter.type = req.query.type;
    const [game] = await Game.aggregate([
      { $match: filter },
      { $sample: { size: 1 } },
    ]);
    if (!game) return res.status(404).json({ error: 'No games available' });
    res.json({ game });
  } catch (err) {
    next(err);
  }
});

// Session routes must be registered before /:gameId
router.post('/sessions/:sessionId/action', requireAuth, async (req, res, next) => {
  try {
    const result = await applyAction(req.userId, req.params.sessionId, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/sessions/:sessionId', requireAuth, async (req, res, next) => {
  try {
    const session = await GameSession.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    });
    if (!session) return res.status(404).json({ error: 'Session not found' });
    res.json({
      sessionId: session._id,
      gameId: session.gameId,
      status: session.status,
      state: session.state,
      amount: session.amount,
      initialAmount: session.initialAmount,
      multiplier: session.multiplier,
      payout: session.payout,
      won: session.won,
      fairness: session.fairness,
      params: session.params,
      actions: session.actions,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:gameId', async (req, res, next) => {
  try {
    const game = await Game.findOne({ gameId: req.params.gameId, enabled: true });
    if (!game) return res.status(404).json({ error: 'Game not found' });
    res.json({ game });
  } catch (err) {
    next(err);
  }
});

router.post('/:gameId/start', requireAuth, async (req, res, next) => {
  try {
    const result = await startGame(req.userId, req.params.gameId, req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
