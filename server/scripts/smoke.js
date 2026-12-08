/**
 * In-memory smoke test: bets, AES-256 fairness, and verification.
 */

process.env.JWT_SECRET = 'smoke-test-secret';
process.env.STARTING_BALANCE = '10000';
process.env.DAILY_CLAIM_AMOUNT = '1000';

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { FairRng } = require('../fairness/rng');

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function main() {
  const a = new FairRng({
    serverSeed: 'abc',
    clientSeed: 'client',
    nonce: 0,
    gameId: 'dice',
  });
  const b = new FairRng({
    serverSeed: 'abc',
    clientSeed: 'client',
    nonce: 0,
    gameId: 'dice',
  });
  assert(a.nextU32() === b.nextU32(), 'AES stream is not deterministic');

  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('bet777');
  await mongoose.connect(process.env.MONGODB_URI);

  const { GAMES } = require('../seed/games');
  const Game = require('../models/Game');
  const User = require('../models/User');
  const Bet = require('../models/Bet');
  await Game.insertMany(GAMES);

  const { startGame, applyAction } = require('../services/gameService');
  const { rotateServerSeed } = require('../fairness/seeds');
  const { verifyRound } = require('../fairness/verify');

  const user = await User.create({
    username: 'smoketest',
    passwordHash: await bcrypt.hash('password123', 10),
    balance: 100000,
  });

  const dice = await startGame(user._id, 'dice', {
    amount: 100,
    target: 2,
    condition: 'over',
  });
  assert(dice.fairness.serverSeedHash.length === 64, 'missing seed hash');
  assert(!dice.fairness.serverSeed, 'server seed leaked on the bet response');

  const mines = await startGame(user._id, 'mines', { amount: 50, mines: 3 });
  let blocked = false;
  try {
    await rotateServerSeed(user._id);
  } catch (err) {
    blocked = err.status === 409;
  }
  assert(blocked, 'rotate should be blocked while a game is active');

  let minesState = mines;
  for (let index = 0; minesState.status === 'active' && index < 25; index += 1) {
    minesState = await applyAction(user._id, mines.sessionId, { action: 'reveal', index });
  }
  assert(minesState.status === 'completed', 'mines did not finish');

  const table = [
    ['blackjack', { amount: 25 }, 'stand'],
    ['crash', { amount: 10 }, 'cashout'],
    ['road-hopper', { amount: 10 }, 'hop'],
    ['plinko', { amount: 10, rows: 8, risk: 'low' }, null],
    ['roulette', { amount: 10, betType: 'color', value: 'red' }, null],
    ['case-opening', { amount: 10 }, null],
    ['packdraw', { amount: 10 }, null],
    ['lucky-777', { amount: 10 }, null],
  ];

  for (const [gameId, body, follow] of table) {
    const started = await startGame(user._id, gameId, body);
    if (started.status === 'active' && follow) {
      const action = { action: follow };
      if (follow === 'cashout' && gameId === 'crash') action.multiplier = 1.5;
      const after = await applyAction(user._id, started.sessionId, action);
      if (after.status === 'active' && gameId === 'road-hopper') {
        await applyAction(user._id, started.sessionId, { action: 'cashout' });
      }
      if (after.status === 'active' && gameId === 'blackjack') {
        await applyAction(user._id, started.sessionId, { action: 'stand' });
      }
    }
  }

  const revealed = await rotateServerSeed(user._id);
  const bets = await Bet.find({ userId: user._id });
  assert(bets.length >= 8, `expected bets, got ${bets.length}`);

  for (const bet of bets) {
    const check = verifyRound({
      serverSeed: revealed.revealedServerSeed,
      clientSeed: bet.fairness.clientSeed,
      nonce: bet.fairness.nonce,
      gameId: bet.gameId,
      initialAmount: bet.initialAmount,
      params: bet.params,
      actions: bet.actions,
      expected: {
        serverSeedHash: bet.fairness.serverSeedHash,
        multiplier: bet.multiplier,
        payout: bet.payout,
        won: bet.won,
      },
    });
    if (!check.ok) {
      console.error('VERIFY FAIL', bet.gameId, check);
      process.exit(1);
    }
    console.log('verified', bet.gameId, 'nonce', bet.fairness.nonce);
  }

  console.log('SMOKE_OK');
  await mongoose.disconnect();
  await mongod.stop();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
