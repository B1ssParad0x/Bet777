const { roundMoney, requireRng } = require('./helpers');

const PRIZES = [
  { id: 'coins', rarity: 'common', weight: 50, multiplier: 0.5 },
  { id: 'ring', rarity: 'uncommon', weight: 25, multiplier: 1.5 },
  { id: 'trophy', rarity: 'rare', weight: 15, multiplier: 3 },
  { id: 'crown', rarity: 'epic', weight: 8, multiplier: 8 },
  { id: 'legendary_chest', rarity: 'legendary', weight: 2, multiplier: 25 },
];

function pickPrize(rng) {
  const total = PRIZES.reduce((s, p) => s + p.weight, 0);
  let roll = rng.nextInt(total) + 1;
  for (const prize of PRIZES) {
    roll -= prize.weight;
    if (roll <= 0) return prize;
  }
  return PRIZES[0];
}

function start(amount, options = {}) {
  const prize = pickPrize(requireRng(options));
  const multiplier = prize.multiplier;
  const payout = roundMoney(amount * multiplier);

  return {
    status: 'completed',
    secret: {},
    state: { prize },
    multiplier,
    payout,
    won: payout >= amount,
  };
}

function action() {
  const err = new Error('Case opening resolves on start; no further actions');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
