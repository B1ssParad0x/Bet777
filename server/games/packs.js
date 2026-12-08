const { roundMoney, requireRng } = require('./helpers');

const CARDS = [
  { rarity: 'common', weight: 55, multiplier: 0.4 },
  { rarity: 'uncommon', weight: 25, multiplier: 1.2 },
  { rarity: 'rare', weight: 12, multiplier: 3 },
  { rarity: 'epic', weight: 6, multiplier: 8 },
  { rarity: 'legendary', weight: 2, multiplier: 20 },
];

function pickCard(rng) {
  const total = CARDS.reduce((s, c) => s + c.weight, 0);
  let roll = rng.nextInt(total) + 1;
  for (const card of CARDS) {
    roll -= card.weight;
    if (roll <= 0) return card;
  }
  return CARDS[0];
}

function start(amount, options = {}) {
  const rng = requireRng(options);
  const pulls = [pickCard(rng), pickCard(rng), pickCard(rng)];
  const multiplier = roundMoney(pulls.reduce((s, c) => s + c.multiplier, 0) / pulls.length);
  const payout = roundMoney(amount * multiplier);

  return {
    status: 'completed',
    secret: {},
    state: { pulls },
    multiplier,
    payout,
    won: payout >= amount,
  };
}

function action() {
  const err = new Error('Pack draw resolves on start; no further actions');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
