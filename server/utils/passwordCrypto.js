/**
 * Bet777 — Salted bcrypt hashing + AES-256-GCM encryption at rest.
 *
 * Sign-up:
 *   1. Hash plaintext password with salted bcrypt (10 cost rounds).
 *   2. Encrypt the bcrypt digest with AES-256-GCM using a 256-bit server key
 *      derived via SHA-256 from PASSWORD_SECRET / JWT_SECRET.
 *   3. Store `enc:v1:<ivHex>:<tagHex>:<cipherHex>` in MongoDB.
 *
 * Login:
 *   1. Decrypt the stored AES-256-GCM payload in memory (backward-compatible
 *      with legacy `$2a$`/`$2b$` bcrypt strings).
 *   2. Run constant-time `bcrypt.compare(password, digest)`.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const PREFIX = 'enc:v1:';
const BCRYPT_ROUNDS = 10;

function getKey() {
  const secret = process.env.PASSWORD_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET or PASSWORD_SECRET is required for password encryption');
  }
  return crypto.createHash('sha256').update(`bet777-pw-aes256:${secret}`, 'utf8').digest();
}

function encryptDigest(bcryptHash) {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(bcryptHash, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptDigest(stored) {
  if (!stored || !stored.startsWith(PREFIX)) {
    return stored;
  }
  const parts = stored.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted password payload');
  }
  const [ivHex, tagHex, cipherHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

async function hashAndEncryptPassword(password) {
  const digest = await bcrypt.hash(password, BCRYPT_ROUNDS);
  return encryptDigest(digest);
}

async function verifyPassword(password, stored) {
  let digest;
  try {
    digest = decryptDigest(stored);
  } catch {
    return { ok: false, needsUpgrade: false };
  }
  const ok = await bcrypt.compare(password, digest);
  const needsUpgrade = ok && !String(stored).startsWith(PREFIX);
  return { ok, needsUpgrade, upgraded: needsUpgrade ? encryptDigest(digest) : null };
}

module.exports = {
  PREFIX,
  hashAndEncryptPassword,
  verifyPassword,
};
