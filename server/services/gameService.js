/**
 * Bet777 — Start sessions, apply actions, settle bets + balances
 */

const Game = require('../models/Game');
const GameSession = require('../models/GameSession');
const Bet = require('../models/Bet');
const Transaction = require('../models/Transaction');
const { getEngine } = require('../games');
const { debit, credit } = require('../utils/balance');

async function recordBet(userId, game, session, result) {
  return Bet.create({
    userId,
    game: game.name,
    gameId: game.gameId,
    sessionId: session._id,
    amount: session.amount + (result.extraDebit || 0),
    multiplier: result.multiplier,
    payout: result.payout,
    won: Boolean(result.won),
    result: result.state,
  });
}

async function finalizeIfNeeded(userId, game, session, result) {
  if (result.status !== 'completed') {
    return { session, balance: null, bet: null };
  }

  let user = null;
  if (result.payout > 0) {
    user = await credit(userId, result.payout);
    await Transaction.create({
      userId,
      type: 'payout',
      amount: result.payout,
      balanceAfter: user.balance,
      note: `${game.gameId} payout`,
    });
  }

  const bet = await recordBet(userId, game, session, result);
  return { session, balance: user ? user.balance : null, bet };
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

  const engine = getEngine(gameId);
  const result = engine.start(amount, body, gameId);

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
    status: result.status,
    secret: result.secret,
    state: result.state,
    multiplier: result.multiplier,
    payout: result.payout,
    won: result.won,
  });

  let balance = user.balance;
  let bet = null;

  if (result.status === 'completed') {
    const finished = await finalizeIfNeeded(userId, game, session, result);
    if (finished.balance != null) balance = finished.balance;
    bet = finished.bet;
  }

  return {
    sessionId: session._id,
    gameId,
    status: result.status,
    state: result.state,
    multiplier: result.multiplier,
    payout: result.payout,
    won: result.won,
    balance,
    bet,
  };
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

  const game = await Game.findOne({ gameId: session.gameId });
  if (!game) {
    const err = new Error('Game not found');
    err.status = 404;
    throw err;
  }

  const engine = getEngine(session.gameId);
  const result = engine.action(
    {
      status: session.status,
      amount: session.amount,
      secret: session.secret,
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
  session.secret = result.secret;
  session.state = result.state;
  session.multiplier = result.multiplier;
  session.payout = result.payout;
  session.won = result.won;
  await session.save();

  let bet = null;
  if (result.status === 'completed') {
    const finished = await finalizeIfNeeded(userId, game, session, result);
    if (finished.balance != null) balance = finished.balance;
    bet = finished.bet;

    if (balance == null) {
      const User = require('../models/User');
      const u = await User.findById(userId);
      balance = u.balance;
    }
  } else if (balance == null) {
    const User = require('../models/User');
    const u = await User.findById(userId);
    balance = u.balance;
  }

  return {
    sessionId: session._id,
    gameId: session.gameId,
    status: result.status,
    state: result.state,
    multiplier: result.multiplier,
    payout: result.payout,
    won: result.won,
    balance,
    bet,
  };
}

module.exports = { startGame, applyAction };
