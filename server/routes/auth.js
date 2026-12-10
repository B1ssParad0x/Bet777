/**
 * Bet777 — Auth routes
 * POST /api/auth/register  { username, password }
 * POST /api/auth/login     { username, password }
 * POST /api/auth/logout
 * GET  /api/auth/me
 */

const express = require('express');
const User = require('../models/User');
const { requireAuth, signToken } = require('../middleware/auth');
const { createSeedMaterial, randomClientSeed } = require('../fairness/rng');
const { hashAndEncryptPassword, verifyPassword } = require('../utils/passwordCrypto');

const router = express.Router();

router.post('/register', async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    if (username.length < 3 || username.length > 24) {
      return res.status(400).json({ error: 'Username must be 3-24 characters' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ username });
    if (existing) {
      return res.status(409).json({ error: 'Username already taken' });
    }

    const passwordHash = await hashAndEncryptPassword(password);
    const starting = Number(process.env.STARTING_BALANCE || 10000);
    const seeds = createSeedMaterial();

    const user = await User.create({
      username,
      passwordHash,
      balance: starting,
      clientSeed: randomClientSeed(),
      serverSeed: seeds.serverSeed,
      serverSeedHash: seeds.serverSeedHash,
      nonce: 0,
    });

    const token = signToken(user._id.toString());
    res.status(201).json({ token, user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const { ok, needsUpgrade, upgraded } = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    if (needsUpgrade && upgraded) {
      user.passwordHash = upgraded;
      await user.save();
    }

    const token = signToken(user._id.toString());
    res.json({ token, user: user.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, (req, res) => {
  // JWT is stateless; client discards the token.
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toSafeJSON() });
});

module.exports = router;
