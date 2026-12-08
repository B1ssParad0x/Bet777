const { roundMoney, requireRng } = require('./helpers');

const RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/**
 * Instant roulette.
 * Body: { amount, betType: 'number'|'color'|'parity', value }
 * color: red|black, parity: even|odd, number: 0-36
 */

function payoutFor(betType, value, result) {
  if (betType === 'number') {
    return Number(value) === result ? 36 : 0;
  }
  if (result === 0) return 0;
  if (betType === 'color') {
    const isRed = RED.has(result);
    if (value === 'red' && isRed) return 2;
    if (value === 'black' && !isRed) return 2;
    return 0;
  }
  if (betType === 'parity') {
    const isEven = result % 2 === 0;
    if (value === 'even' && isEven) return 2;
    if (value === 'odd' && !isEven) return 2;
    return 0;
  }
  return 0;
}

function start(amount, options = {}) {
  const rng = requireRng(options);
  const betType = options.betType || 'color';
  const value = options.value ?? 'red';

  if (!['number', 'color', 'parity'].includes(betType)) {
    const err = new Error('Invalid betType');
    err.status = 400;
    throw err;
  }

  const result = rng.nextInt(37);
  const multiplier = payoutFor(betType, value, result);
  const payout = multiplier > 0 ? roundMoney(amount * multiplier) : 0;

  return {
    status: 'completed',
    secret: {},
    state: {
      result,
      color: result === 0 ? 'green' : RED.has(result) ? 'red' : 'black',
      betType,
      value,
    },
    multiplier,
    payout,
    won: payout > 0,
  };
}

function action() {
  const err = new Error('Roulette resolves on start; no further actions');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
