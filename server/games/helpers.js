/**
 * Shared card helpers. Every random draw goes through the provably fair RNG.
 */

function shuffle(array, rng) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildDeck(rng) {
  const suits = ['h', 'd', 'c', 's'];
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const deck = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      deck.push({ rank, suit, code: `${rank}${suit}` });
    }
  }
  return shuffle(deck, rng);
}

function cardValue(card) {
  if (['J', 'Q', 'K'].includes(card.rank)) return 10;
  if (card.rank === 'A') return 11;
  return Number(card.rank);
}

function handTotal(cards) {
  let total = cards.reduce((sum, c) => sum + cardValue(c), 0);
  let aces = cards.filter((c) => c.rank === 'A').length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

function roundMoney(n) {
  return Math.round(n * 100) / 100;
}

function requireRng(options) {
  if (!options || !options.rng) {
    const err = new Error('Provably fair RNG is required');
    err.status = 500;
    throw err;
  }
  return options.rng;
}

module.exports = {
  shuffle,
  buildDeck,
  handTotal,
  roundMoney,
  requireRng,
};
