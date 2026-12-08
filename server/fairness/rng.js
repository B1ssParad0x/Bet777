/**
 * Provably fair RNG.
 *
 * Algorithm id: aes-256-ctr-sha256-v1
 *
 * Before a bet, the server publishes serverSeedHash = SHA-256(serverSeed).
 * The seed stays secret until the player rotates it.
 *
 * Each draw c = 0, 1, 2, ... is an independent AES-256-CTR block:
 *   key   = SHA-256(serverSeed + ":aes-256-key")          // 32 bytes
 *   label = gameId + ":" + clientSeed + ":" + nonce + ":" + c
 *   iv    = SHA-256("iv:" + label).subarray(0, 16)        // 16 bytes
 *   block = AES-256-CTR-encrypt(key, iv, 16 zero bytes)   // keystream
 *   u32   = first 4 bytes of block, big-endian
 *
 * Integers use rejection sampling so the result is unbiased.
 * Anyone with the revealed server seed, the client seed, and the nonce
 * can recompute every draw.
 */

const crypto = require('crypto');

const ALGORITHM = 'aes-256-ctr-sha256-v1';

function sha256Hex(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest('hex');
}

function sha256Bytes(text) {
  return crypto.createHash('sha256').update(String(text), 'utf8').digest();
}

function createSeedMaterial() {
  const serverSeed = crypto.randomBytes(32).toString('hex');
  return {
    serverSeed,
    serverSeedHash: sha256Hex(serverSeed),
  };
}

function randomClientSeed() {
  return crypto.randomBytes(16).toString('hex');
}

class FairRng {
  constructor({ serverSeed, clientSeed, nonce, gameId, cursor = 0 }) {
    if (!serverSeed) throw new Error('serverSeed is required');
    if (clientSeed == null || clientSeed === '') throw new Error('clientSeed is required');
    if (nonce == null || Number.isNaN(Number(nonce))) throw new Error('nonce is required');
    if (!gameId) throw new Error('gameId is required');

    this.serverSeed = String(serverSeed);
    this.clientSeed = String(clientSeed);
    this.nonce = Number(nonce);
    this.gameId = String(gameId);
    this.cursor = Number(cursor) || 0;
    this.key = sha256Bytes(`${this.serverSeed}:aes-256-key`);
  }

  nextBlock() {
    const label = `${this.gameId}:${this.clientSeed}:${this.nonce}:${this.cursor}`;
    const iv = sha256Bytes(`iv:${label}`).subarray(0, 16);
    const cipher = crypto.createCipheriv('aes-256-ctr', this.key, iv);
    const block = Buffer.concat([cipher.update(Buffer.alloc(16, 0)), cipher.final()]);
    this.cursor += 1;
    return block;
  }

  nextU32() {
    return this.nextBlock().readUInt32BE(0);
  }

  /** Integer in [0, maxExclusive). */
  nextInt(maxExclusive) {
    const max = Number(maxExclusive);
    if (!Number.isInteger(max) || max <= 0) {
      throw new Error('maxExclusive must be a positive integer');
    }
    if (max === 1) return 0;
    if (max > 0x100000000) {
      throw new Error('maxExclusive must be <= 2^32');
    }

    const limit = Math.floor(0x100000000 / max) * max;
    let value = this.nextU32();
    while (value >= limit) {
      value = this.nextU32();
    }
    return value % max;
  }

  nextIntInclusive(min, max) {
    return min + this.nextInt(max - min + 1);
  }

  /** Float in [0, 1). */
  nextFloat() {
    return this.nextU32() / 0x100000000;
  }
}

function publicFairness(snapshot) {
  return {
    algorithm: ALGORITHM,
    serverSeedHash: snapshot.serverSeedHash,
    clientSeed: snapshot.clientSeed,
    nonce: snapshot.nonce,
  };
}

module.exports = {
  ALGORITHM,
  FairRng,
  sha256Hex,
  createSeedMaterial,
  randomClientSeed,
  publicFairness,
};
