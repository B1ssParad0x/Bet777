/**
 * Per-user seed pair. The hash is public; the seed is revealed on rotate.
 */

const User = require('../models/User');
const SeedArchive = require('../models/SeedArchive');
const GameSession = require('../models/GameSession');
const { createSeedMaterial, randomClientSeed, sha256Hex } = require('./rng');

const CLIENT_SEED_RE = /^[A-Za-z0-9_-]{1,64}$/;

async function ensureSeeds(user) {
  let changed = false;
  if (!user.serverSeed) {
    const seeds = createSeedMaterial();
    user.serverSeed = seeds.serverSeed;
    user.serverSeedHash = seeds.serverSeedHash;
    changed = true;
  }
  if (!user.clientSeed) {
    user.clientSeed = randomClientSeed();
    changed = true;
  }
  if (user.nonce == null) {
    user.nonce = 0;
    changed = true;
  }
  if (changed) await user.save();
  return user;
}

async function consumeNonce(userId) {
  let user = await User.findById(userId).select('+serverSeed');
  if (!user) {
    const err = new Error('User not found');
    err.status = 404;
    throw err;
  }

  await ensureSeeds(user);

  const current = await User.findOneAndUpdate(
    { _id: userId },
    { $inc: { nonce: 1 } },
    { new: false }
  ).select('+serverSeed');

  return {
    serverSeed: current.serverSeed,
    serverSeedHash: current.serverSeedHash,
    clientSeed: current.clientSeed,
    nonce: current.nonce,
  };
}

async function getPublicSeeds(userId) {
  const user = await User.findById(userId).select('+serverSeed');
  await ensureSeeds(user);
  return {
    serverSeedHash: user.serverSeedHash,
    clientSeed: user.clientSeed,
    nonce: user.nonce,
    previousServerSeed: user.previousServerSeed || '',
    previousServerSeedHash: user.previousServerSeedHash || '',
  };
}

async function setClientSeed(userId, clientSeed) {
  const next = String(clientSeed || '').trim();
  if (!CLIENT_SEED_RE.test(next)) {
    const err = new Error('Client seed must be 1-64 characters: letters, numbers, _ or -');
    err.status = 400;
    throw err;
  }

  const user = await User.findById(userId).select('+serverSeed');
  await ensureSeeds(user);
  user.clientSeed = next;
  await user.save();
  return getPublicSeeds(userId);
}

async function rotateServerSeed(userId) {
  const active = await GameSession.countDocuments({ userId, status: 'active' });
  if (active > 0) {
    const err = new Error('Finish active games before rotating the server seed');
    err.status = 409;
    throw err;
  }

  const user = await User.findById(userId).select('+serverSeed');
  await ensureSeeds(user);

  const revealedServerSeed = user.serverSeed;
  const revealedHash = user.serverSeedHash;

  if (sha256Hex(revealedServerSeed) !== revealedHash) {
    const err = new Error('Stored server seed does not match its hash');
    err.status = 500;
    throw err;
  }

  await SeedArchive.create({
    userId,
    serverSeed: revealedServerSeed,
    serverSeedHash: revealedHash,
    finalNonce: user.nonce,
  });

  const next = createSeedMaterial();
  user.previousServerSeed = revealedServerSeed;
  user.previousServerSeedHash = revealedHash;
  user.serverSeed = next.serverSeed;
  user.serverSeedHash = next.serverSeedHash;
  user.nonce = 0;
  await user.save();

  return {
    revealedServerSeed,
    revealedServerSeedHash: revealedHash,
    serverSeedHash: next.serverSeedHash,
    clientSeed: user.clientSeed,
    nonce: 0,
  };
}

module.exports = {
  consumeNonce,
  getPublicSeeds,
  setClientSeed,
  rotateServerSeed,
  ensureSeeds,
};
