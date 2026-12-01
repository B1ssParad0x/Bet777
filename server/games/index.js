/**
 * Bet777 — Game engine registry
 */

const dice = require('./dice');
const roulette = require('./roulette');
const plinko = require('./plinko');
const slots = require('./slots');
const cases = require('./cases');
const packs = require('./packs');
const blackjack = require('./blackjack');
const mines = require('./mines');
const crash = require('./crash');
const roadHopper = require('./roadHopper');

const engines = {
  dice,
  roulette,
  plinko,
  blackjack,
  mines,
  crash,
  'road-hopper': roadHopper,
  'case-opening': cases,
  packdraw: packs,
  'lucky-777': {
    start: (amount, options) => slots.start(amount, options, 'lucky-777'),
    action: slots.action,
  },
  'fruit-frenzy': {
    start: (amount, options) => slots.start(amount, options, 'fruit-frenzy'),
    action: slots.action,
  },
  'candy-cluster': {
    start: (amount, options) => slots.start(amount, options, 'candy-cluster'),
    action: slots.action,
  },
  'dessert-drop': {
    start: (amount, options) => slots.start(amount, options, 'dessert-drop'),
    action: slots.action,
  },
  'thunder-summit': {
    start: (amount, options) => slots.start(amount, options, 'thunder-summit'),
    action: slots.action,
  },
};

function getEngine(gameId) {
  const engine = engines[gameId];
  if (!engine) {
    const err = new Error(`No engine for game: ${gameId}`);
    err.status = 404;
    throw err;
  }
  return engine;
}

module.exports = { getEngine, engines };
