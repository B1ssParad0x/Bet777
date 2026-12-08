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
const crossyRoad = require('./crossyRoad');

const engines = {
  dice,
  roulette,
  plinko,
  blackjack,
  mines,
  crash,
  'road-hopper': crossyRoad,
  'crossy-road': crossyRoad,
  'angry-birds': crossyRoad,
  'case-opening': cases,
  packdraw: packs,
  'lucky-777': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'lucky-777'),
    action: slots.action,
  },
  'fruit-frenzy': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'fruit-frenzy'),
    action: slots.action,
  },
  'candy-cluster': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'candy-cluster'),
    action: slots.action,
  },
  'dessert-drop': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'dessert-drop'),
    action: slots.action,
  },
  'thunder-summit': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'thunder-summit'),
    action: slots.action,
  },
  'gates-of-olympus': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'gates-of-olympus'),
    action: slots.action,
  },
  'sugar-rush': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'sugar-rush'),
    action: slots.action,
  },
  'sweet-bonanza': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'sweet-bonanza'),
    action: slots.action,
  },
  'fruit-party': {
    start: (amount, options, gameId) => slots.start(amount, options, gameId || 'fruit-party'),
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
