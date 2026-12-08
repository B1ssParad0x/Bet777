const { roundMoney, requireRng } = require('./helpers');

/**
 * Crash point via house-edged exponential distribution.
 * h is the first AES-256 draw. Instant bust chance is built into the formula.
 */
function generateCrashPoint(rng) {
  const e = 2 ** 32;
  const h = rng.nextU32();
  const point = Math.floor((100 * e - h) / (e - h)) / 100;
  return Math.max(1, point);
}

function publicState(secret, status, cashedAt = null) {
  return {
    status,
    cashedAt,
    // Reveal crash point only when round finished
    crashPoint: status === 'completed' ? secret.crashPoint : undefined,
  };
}

function start(amount, options = {}) {
  const crashPoint = generateCrashPoint(requireRng(options));
  return {
    status: 'active',
    secret: { crashPoint },
    state: publicState({ crashPoint }, 'active'),
    multiplier: 0,
    payout: 0,
    won: false,
  };
}

function action(session, payload = {}) {
  if (session.status !== 'active') {
    const err = new Error('Session is not active');
    err.status = 400;
    throw err;
  }

  const move = payload.action || payload.type;
  const secret = session.secret;
  const amount = session.amount;

  if (move === 'cashout') {
    const at = Number(payload.multiplier);
    if (!at || at < 1.01) {
      const err = new Error('cashout multiplier must be >= 1.01');
      err.status = 400;
      throw err;
    }

    if (at > secret.crashPoint) {
      return {
        status: 'completed',
        secret,
        state: publicState(secret, 'completed', at),
        multiplier: 0,
        payout: 0,
        won: false,
      };
    }

    const multiplier = roundMoney(at);
    const payout = roundMoney(amount * multiplier);
    return {
      status: 'completed',
      secret,
      state: publicState(secret, 'completed', at),
      multiplier,
      payout,
      won: true,
    };
  }

  if (move === 'tick') {
    const at = Number(payload.multiplier);
    if (!(at >= 1)) {
      const err = new Error('tick multiplier must be >= 1');
      err.status = 400;
      throw err;
    }
    if (at > secret.crashPoint) {
      return {
        status: 'completed',
        secret,
        state: publicState(secret, 'completed', at),
        multiplier: 0,
        payout: 0,
        won: false,
      };
    }
    return {
      status: 'active',
      secret,
      state: { ...publicState(secret, 'active'), displayed: at },
      multiplier: 0,
      payout: 0,
      won: false,
    };
  }

  if (move === 'bust') {
    // Client notifies that the displayed crash animation ended without cashout
    return {
      status: 'completed',
      secret,
      state: publicState(secret, 'completed'),
      multiplier: 0,
      payout: 0,
      won: false,
    };
  }

  const err = new Error('Invalid crash action (cashout|bust)');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
