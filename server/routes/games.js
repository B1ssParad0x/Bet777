/**
 * Bet777 — Games routes
 * GET  /api/games                              — lobby catalog
 * POST /api/games/:gameId/start                — place bet, open session { amount }
 * POST /api/games/sessions/:sessionId/action   — hit/stand/spin/cashout, etc.
 */

const express = require('express');
const router = express.Router();

// TODO: catalog, start, action handlers (results generated server-side)

module.exports = router;
