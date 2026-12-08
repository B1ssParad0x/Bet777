/**
 * Bet777 — Start sessions, apply actions, settle bets + balances.
 * Every round is tied to one AES-256-CTR nonce.
 */

const Game = require('../models/Game');
const GameSession = require('../models/GameSession');
const Bet = require('../models/Bet');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const { getEngine } = require('../games');
const { debit, credit } = require('../utils/balance');
const { FairRng, publicFairness } = require('../fairness/rng');
const { consumeNonce } = require('../fairness/seeds');

const PARAM_KEYS = ['target', 'condition', 'betType', 'value', 'rows', 'risk', 'mines'];

function pickParams(body) {
  const params = {};
  for (const key of PARAM_KEYS) {
    if (body[key] !== undefined) params[key] = body[key];
  }
  return params;
}

function pickAction(body) {
  const action = {};
  if (body.action != null) action.action = body.action;
  if (body.type != null) action.type = body.type;
  if (body.index != null) action.index = body.index;
  if (body.multiplier != null) action.multiplier = body.multiplier;
  return action;
}

function shape(session, balance, bet) {
  return {
    sessionId: session._id,
    gameId: session.gameId,
    status: session.status,
    state: session.state,
    multiplier: session.multiplier,
    payout: session.payout,
    won: session.won,
    balance,
    bet,
    fairness: session.fairness,
    params: session.params,
    actions: session.actions,
  };
}

async function recordBet(userId, game, session, result) {
  return Bet.create({
    userId,
    game: game.name,
    gameId: game.gameId,
    sessionId: session._id,
    amount: session.amount,
    initialAmount: session.initialAmount,
    multiplier: result.multiplier,
    payout: result.payout,
    won: Boolean(result.won),
    result: result.state,
    fairness: session.fairness,
    params: session.params,
    actions: session.actions,
  });
}

async function finalizeIfNeeded(userId, game, session, result) {
  if (result.status !== 'completed') {
    return { balance: null, bet: null };
  }

  let balance = null;
  if (result.payout > 0) {
    const user = await credit(userId, result.payout);
    balance = user.balance;
    await Transaction.create({
      userId,
      type: 'payout',
      amount: result.payout,
      balanceAfter: user.balance,
      note: `${game.gameId} payout`,
    });
  }

  const bet = await recordBet(userId, game, session, result);
  return { balance, bet };
}

async function startGame(userId, gameId, body = {}) {
  const amount = Number(body.amount);
  if (!amount || amount <= 0) {
    const err = new Error('amount must be a positive number');
    err.status = 400;
    throw err;
  }

  const game = await Game.findOne({ gameId, enabled: true });
  if (!game) {
    const err = new Error('Game not found');
    err.status = 404;
    throw err;
  }

  if (amount < game.minBet || amount > game.maxBet) {
    const err = new Error(`Bet must be between ${game.minBet} and ${game.maxBet}`);
    err.status = 400;
    throw err;
  }

  const params = pickParams(body);
  const snapshot = await consumeNonce(userId);
  const rng = new FairRng({ ...snapshot, gameId, cursor: 0 });
  const engine = getEngine(gameId);
  const result = engine.start(amount, { ...params, rng }, gameId);

  const user = await debit(userId, amount);
  await Transaction.create({
    userId,
    type: 'bet',
    amount: -amount,
    balanceAfter: user.balance,
    note: `${gameId} bet`,
  });

  const session = await GameSession.create({
    userId,
    gameId,
    amount,
    initialAmount: amount,
    status: result.status,
    secret: {
      ...(result.secret || {}),
      serverSeed: snapshot.serverSeed,
      rngCursor: rng.cursor,
    },
    state: result.state,
    multiplier: result.multiplier,
    payout: result.payout,
    won: Boolean(result.won),
    fairness: publicFairness(snapshot),
    params,
    actions: [],
  });

  let balance = user.balance;
  let bet = null;

  if (result.status === 'completed') {
    const finished = await finalizeIfNeeded(userId, game, session, result);
    if (finished.balance != null) balance = finished.balance;
    bet = finished.bet;
  }

  return shape(session, balance, bet);
}

async function applyAction(userId, sessionId, body = {}) {
  const session = await GameSession.findOne({ _id: sessionId, userId }).select('+secret');
  if (!session) {
    const err = new Error('Session not found');
    err.status = 404;
    throw err;
  }
  if (session.status !== 'active') {
    const err = new Error('Session is not active');
    err.status = 400;
    throw err;
  }
  if (!session.secret || !session.secret.serverSeed) {
    const err = new Error('Session is missing its fairness seed');
    err.status = 500;
    throw err;
  }

  const game = await Game.findOne({ gameId: session.gameId });
  if (!game) {
    const err = new Error('Game not found');
    err.status = 404;
    throw err;
  }

  const rng = new FairRng({
    serverSeed: session.secret.serverSeed,
    clientSeed: session.fairness.clientSeed,
    nonce: session.fairness.nonce,
    gameId: session.gameId,
    cursor: session.secret.rngCursor || 0,
  });

  const engine = getEngine(session.gameId);
  const result = engine.action(
    {
      status: session.status,
      amount: session.amount,
      secret: session.secret,
      rng,
    },
    body
  );

  let balance = null;

  if (result.extraDebit) {
    const user = await debit(userId, result.extraDebit);
    balance = user.balance;
    session.amount += result.extraDebit;
    await Transaction.create({
      userId,
      type: 'bet',
      amount: -result.extraDebit,
      balanceAfter: user.balance,
      note: `${session.gameId} double`,
    });
  }

  session.status = result.status;
  session.secret = {
    ...(result.secret || {}),
    serverSeed: session.secret.serverSeed,
    rngCursor: rng.cursor,
  };
  session.state = result.state;
  session.multiplier = result.multiplier;
  session.payout = result.payout;
  session.won = Boolean(result.won);
  session.actions.push(pickAction(body));
  session.markModified('secret');
  session.markModified('state');
  session.markModified('actions');
  await session.save();

  let bet = null;
  if (result.status === 'completed') {
    const finished = await finalizeIfNeeded(userId, game, session, result);
    if (finished.balance != null) balance = finished.balance;
    bet = finished.bet;
  }

  if (balance == null) {
    const user = await User.findById(userId);
    balance = user.balance;
  }

  return shape(session, balance, bet);
}

module.exports = { startGame, applyAction };
