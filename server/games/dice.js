const { roundMoney, requireRng } = require('./helpers');

/**
 * Instant dice: win if roll is over/under target.
 * Body on start: { amount, target (2-98), condition: 'over'|'under' }
 */

function start(amount, options = {}) {
  const rng = requireRng(options);
  const target = Number(options.target ?? 50);
  const condition = options.condition === 'under' ? 'under' : 'over';

  if (target < 2 || target > 98) {
    const err = new Error('Target must be between 2 and 98');
    err.status = 400;
    throw err;
  }

  const roll = rng.nextInt(10001) / 100; // 0.00 - 100.00
  const win =
    condition === 'over' ? roll > target : roll < target;

  const winChance = condition === 'over' ? (100 - target) / 100 : target / 100;
  const multiplier = win ? roundMoney(0.99 / winChance) : 0;
  const payout = win ? roundMoney(amount * multiplier) : 0;

  return {
    status: 'completed',
    secret: {},
    state: {
      roll,
      target,
      condition,
      winChance,
    },
    multiplier,
    payout,
    won: win,
  };
}

function action() {
  const err = new Error('Dice resolves on start; no further actions');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
