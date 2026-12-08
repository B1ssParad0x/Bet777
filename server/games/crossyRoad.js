const { roundMoney, requireRng } = require('./helpers');

/** Multiplier ladder per successful hop */
const LADDER = [1.1, 1.25, 1.45, 1.7, 2.1, 2.6, 3.3, 4.2, 5.5, 7.5];

function hitChance(step) {
  return Math.min(0.12 + step * 0.04, 0.55);
}

function publicState(secret, status, hit = false) {
  return {
    status,
    step: secret.step,
    multiplier: secret.step > 0 ? LADDER[secret.step - 1] : 1,
    nextMultiplier: LADDER[secret.step] || null,
    hit,
    maxSteps: LADDER.length,
  };
}

function start(amount, options = {}) {
  requireRng(options);
  const secret = { step: 0 };
  return {
    status: 'active',
    secret,
    state: publicState(secret, 'active'),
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
    if (secret.step < 1) {
      const err = new Error('Hop at least once before cashout');
      err.status = 400;
      throw err;
    }
    const multiplier = LADDER[secret.step - 1];
    const payout = roundMoney(amount * multiplier);
    return {
      status: 'completed',
      secret,
      state: publicState(secret, 'completed'),
      multiplier,
      payout,
      won: true,
    };
  }

  if (move === 'hop') {
    if (secret.step >= LADDER.length) {
      const err = new Error('Already at max hop');
      err.status = 400;
      throw err;
    }

    if (session.rng.nextFloat() < hitChance(secret.step)) {
      return {
        status: 'completed',
        secret,
        state: publicState(secret, 'completed', true),
        multiplier: 0,
        payout: 0,
        won: false,
      };
    }

    secret.step += 1;

    if (secret.step >= LADDER.length) {
      const multiplier = LADDER[LADDER.length - 1];
      const payout = roundMoney(amount * multiplier);
      return {
        status: 'completed',
        secret,
        state: publicState(secret, 'completed'),
        multiplier,
        payout,
        won: true,
      };
    }

    return {
      status: 'active',
      secret,
      state: publicState(secret, 'active'),
      multiplier: 0,
      payout: 0,
      won: false,
    };
  }

  const err = new Error('Invalid road-hopper action (hop|cashout)');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
