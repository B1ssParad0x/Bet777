const { roundMoney, requireRng } = require('./helpers');

const MULTIPLIERS = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
};

function start(amount, options = {}) {
  const rng = requireRng(options);
  const rows = Number(options.rows ?? 12);
  const risk = options.risk || 'medium';

  if (![8, 12, 16].includes(rows)) {
    const err = new Error('rows must be 8, 12, or 16');
    err.status = 400;
    throw err;
  }
  if (!MULTIPLIERS[risk]) {
    const err = new Error('risk must be low, medium, or high');
    err.status = 400;
    throw err;
  }

  const path = [];
  let slot = 0;
  for (let i = 0; i < rows; i += 1) {
    const right = rng.nextFloat() < 0.5;
    path.push(right ? 'R' : 'L');
    if (right) slot += 1;
  }

  const table = MULTIPLIERS[risk][rows];
  const multiplier = table[slot];
  const payout = roundMoney(amount * multiplier);

  return {
    status: 'completed',
    secret: {},
    state: { rows, risk, path, slot, table },
    multiplier,
    payout,
    won: payout > amount,
  };
}

function action() {
  const err = new Error('Plinko resolves on start; no further actions');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
