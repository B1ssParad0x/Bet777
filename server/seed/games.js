/**
 * Seed / upsert the lobby game catalog
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const connectDB = require('../config/db');
const Game = require('../models/Game');

const GAMES = [
  {
    gameId: 'blackjack',
    name: 'Blackjack',
    type: 'table',
    description: 'Hit, stand, or double against the dealer.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/cards/As.svg',
  },
  {
    gameId: 'mines',
    name: 'Mines',
    type: 'table',
    description: 'Reveal safe tiles and cash out before hitting a mine.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/mines/mine.svg',
    config: { gridSize: 25 },
  },
  {
    gameId: 'plinko',
    name: 'Plinko',
    type: 'table',
    description: 'Drop a ball through pegs into multiplier buckets.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/plinko/ball.svg',
  },
  {
    gameId: 'crash',
    name: 'Crash',
    type: 'table',
    description: 'Cash out before the multiplier crashes.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/crash/planet.svg',
  },
  {
    gameId: 'road-hopper',
    name: 'Road Hopper',
    type: 'table',
    description: 'Hop across lanes and cash out before getting hit.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/Crossy_Road/chicken_hit.svg',
  },
  {
    gameId: 'dice',
    name: 'Dice',
    type: 'instant',
    description: 'Roll over or under a target number.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/dice/die_1.svg',
  },
  {
    gameId: 'roulette',
    name: 'Roulette',
    type: 'table',
    description: 'Bet on number, color, or parity.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/roulette/wheel.svg',
  },
  {
    gameId: 'case-opening',
    name: 'Case Opening',
    type: 'instant',
    description: 'Open a case for a random prize multiplier.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/cases/case_closed.svg',
  },
  {
    gameId: 'packdraw',
    name: 'Pack Draw',
    type: 'instant',
    description: 'Rip a pack and reveal three rarity cards.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/packs/pack_open.svg',
  },
  {
    gameId: 'lucky-777',
    name: 'Lucky 777',
    type: 'slot',
    description: 'Classic fruit-and-sevens slot.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/lucky-777/seven.svg',
  },
  {
    gameId: 'fruit-frenzy',
    name: 'Fruit Frenzy',
    type: 'slot',
    description: 'High-energy fruit slot with scatters.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/fruit-frenzy/pineapple.svg',
  },
  {
    gameId: 'candy-cluster',
    name: 'Candy Cluster',
    type: 'slot',
    description: 'Sugar-rush style candy slot.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/candy-cluster/gumdrop.svg',
  },
  {
    gameId: 'dessert-drop',
    name: 'Dessert Drop',
    type: 'slot',
    description: 'Sweet Bonanza-inspired dessert slot.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/dessert-drop/cake.svg',
  },
  {
    gameId: 'thunder-summit',
    name: 'Thunder Summit',
    type: 'slot',
    description: 'Olympus-inspired gem and laurel slot.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/thunder-summit/helm.svg',
  },
  {
    gameId: 'crossy-road',
    name: 'Crossy Road',
    type: 'table',
    description: 'Hop across lanes and cash out before getting hit.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/Crossy_Road/chicken.svg',
  },
  {
    gameId: 'angry-birds',
    name: 'Angry Birds',
    type: 'table',
    description: 'Hop forward and cash out before you get hit.',
    minBet: 1,
    maxBet: 5000,
    thumbnail: '/assets/Crossy_Road/golden_egg.svg',
  },
  {
    gameId: 'gates-of-olympus',
    name: 'Gates of Olympus',
    type: 'slot',
    description: 'Olympus-inspired gem and laurel slot.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/thunder-summit/helm.svg',
  },
  {
    gameId: 'sugar-rush',
    name: 'Sugar Rush',
    type: 'slot',
    description: 'Candy slot with a scatter payline.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/candy-cluster/gumdrop.svg',
  },
  {
    gameId: 'sweet-bonanza',
    name: 'Sweet Bonanza',
    type: 'slot',
    description: 'Dessert slot with a scatter payline.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/dessert-drop/cake.svg',
  },
  {
    gameId: 'fruit-party',
    name: 'Fruit Party',
    type: 'slot',
    description: 'Fruit slot with a scatter payline.',
    minBet: 1,
    maxBet: 2500,
    thumbnail: '/assets/slots/fruit-frenzy/pineapple.svg',
  },
];

async function seedGames() {
  for (const game of GAMES) {
    await Game.findOneAndUpdate({ gameId: game.gameId }, game, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
  }

  console.log(`Seeded ${GAMES.length} games`);
}

module.exports = { GAMES, seedGames };

if (require.main === module) {
  connectDB()
    .then(seedGames)
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
