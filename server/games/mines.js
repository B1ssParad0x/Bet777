const { shuffle, roundMoney, requireRng } = require('./helpers');

const GRID_SIZE = 25;

function multiplierFor(safeRevealed, mines) {
  if (safeRevealed === 0) return 1;
  const safe = GRID_SIZE - mines;
  let multi = 1;
  for (let i = 0; i < safeRevealed; i += 1) {
    multi *= (GRID_SIZE - i) / (safe - i);
  }
  return roundMoney(multi * 0.97);
}

function publicState(secret, status, hit = false) {
  return {
    status,
    mines: secret.mines,
    revealed: secret.revealed,
    safeRevealed: secret.safeRevealed,
    multiplier: multiplierFor(secret.safeRevealed, secret.mines),
    hit,
    // Only reveal mine map when finished
    minePositions: status === 'completed' ? secret.minePositions : undefined,
  };
}

function start(amount, options = {}) {
  const mines = Number(options.mines ?? 3);
  if (mines < 1 || mines > 24) {
    const err = new Error('mines must be between 1 and 24');
    err.status = 400;
    throw err;
  }

  const positions = shuffle([...Array(GRID_SIZE).keys()], requireRng(options)).slice(0, mines);
  const secret = {
    mines,
    minePositions: positions,
    revealed: [],
    safeRevealed: 0,
  };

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
    if (secret.safeRevealed < 1) {
      const err = new Error('Reveal at least one safe tile before cashout');
      err.status = 400;
      throw err;
    }
    const multiplier = multiplierFor(secret.safeRevealed, secret.mines);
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

  if (move === 'reveal') {
    const index = Number(payload.index);
    if (!Number.isInteger(index) || index < 0 || index >= GRID_SIZE) {
      const err = new Error('index must be 0-24');
      err.status = 400;
      throw err;
    }
    if (secret.revealed.includes(index)) {
      const err = new Error('Tile already revealed');
      err.status = 400;
      throw err;
    }

    secret.revealed.push(index);

    if (secret.minePositions.includes(index)) {
      return {
        status: 'completed',
        secret,
        state: publicState(secret, 'completed', true),
        multiplier: 0,
        payout: 0,
        won: false,
      };
    }

    secret.safeRevealed += 1;
    const safeTotal = GRID_SIZE - secret.mines;
    if (secret.safeRevealed >= safeTotal) {
      const multiplier = multiplierFor(secret.safeRevealed, secret.mines);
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

  const err = new Error('Invalid mines action (reveal|cashout)');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
