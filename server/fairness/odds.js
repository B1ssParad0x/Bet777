/**
 * How each game consumes the AES-256-CTR stream.
 * Draws start at cursor 0 for every bet.
 */

const GAMES = {
  dice: {
    name: 'Dice',
    draws: 'nextInt(10001) / 100 gives the roll from 0.00 to 100.00.',
    houseEdge: '1% (payout is 0.99 / win chance).',
  },
  roulette: {
    name: 'Roulette',
    draws: 'nextInt(37) is the pocket 0-36. Straight-up pays 36x, even-money pays 2x, 0 loses even-money bets.',
    houseEdge: 'About 2.7% on even-money and straight bets (single zero).',
  },
  plinko: {
    name: 'Plinko',
    draws: 'One nextFloat() < 0.5 per row decides right vs left. The final slot indexes the risk table.',
    houseEdge: 'Built into the published bucket multipliers.',
  },
  blackjack: {
    name: 'Blackjack',
    draws: 'A 52-card deck is shuffled with Fisher-Yates using nextInt. Hit, stand, and double only consume that deck.',
    houseEdge: 'Blackjack pays 3:2. Dealer stands on 17.',
  },
  mines: {
    name: 'Mines',
    draws: 'Mine positions are the first N indexes of a Fisher-Yates shuffle of 0..24. Reveals do not draw again.',
    houseEdge: '3% (multiplier is 0.97 times the fair combinatorial odds).',
  },
  crash: {
    name: 'Crash',
    draws: 'h = nextU32(). crashPoint = max(1, floor((100 * 2^32 - h) / (2^32 - h)) / 100).',
    houseEdge: 'The formula busts a share of rounds at 1.00x.',
  },
  'road-hopper': {
    name: 'Road Hopper',
    draws: 'Each hop calls nextFloat() and hits when it is below 0.12 + step * 0.04 (capped at 0.55).',
    houseEdge: 'Hit chance rises each lane; the ladder is published on the session.',
  },
  'case-opening': {
    name: 'Case Opening',
    draws: 'One weighted nextInt over the prize table.',
    houseEdge: 'Weights and multipliers are fixed in the game module.',
  },
  packdraw: {
    name: 'Pack Draw',
    draws: 'Three independent weighted nextInt draws. Payout multiplier is their average.',
    houseEdge: 'Weights and multipliers are fixed in the game module.',
  },
  'lucky-777': {
    name: 'Lucky 777',
    draws: '15 symbols, each nextInt(symbolCount), row by row.',
    houseEdge: 'Middle-row payline plus scatter pay, published in the slot module.',
  },
  'fruit-frenzy': {
    name: 'Fruit Frenzy',
    draws: '15 symbols, each nextInt(symbolCount), row by row.',
    houseEdge: 'Same payline rules as the other slots, with this theme\'s symbol list.',
  },
  'candy-cluster': {
    name: 'Candy Cluster',
    draws: '15 symbols, each nextInt(symbolCount), row by row.',
    houseEdge: 'Same payline rules as the other slots, with this theme\'s symbol list.',
  },
  'dessert-drop': {
    name: 'Dessert Drop',
    draws: '15 symbols, each nextInt(symbolCount), row by row.',
    houseEdge: 'Same payline rules as the other slots, with this theme\'s symbol list.',
  },
  'thunder-summit': {
    name: 'Thunder Summit',
    draws: '15 symbols, each nextInt(symbolCount), row by row.',
    houseEdge: 'Same payline rules as the other slots, with this theme\'s symbol list.',
  },
};

module.exports = { GAMES };
