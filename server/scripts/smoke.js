/**
 * In-memory smoke test for core API flows (no Atlas required).
 */

process.env.JWT_SECRET = 'smoke-test-secret';
process.env.STARTING_BALANCE = '10000';
process.env.DAILY_CLAIM_AMOUNT = '1000';

const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function main() {
  const mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri('bet777');
  await mongoose.connect(process.env.MONGODB_URI);

  const { GAMES } = require('../seed/games');
  const Game = require('../models/Game');
  const User = require('../models/User');
  await Game.insertMany(GAMES);

  const { startGame, applyAction } = require('../services/gameService');
  const { signToken } = require('../middleware/auth');

  const user = await User.create({
    username: 'smoketest',
    passwordHash: await bcrypt.hash('password123', 10),
    balance: 10000,
  });

  const dice = await startGame(user._id, 'dice', {
    amount: 100,
    target: 2,
    condition: 'over',
  });
  console.log('dice balance', dice.balance, 'payout', dice.payout);

  const mines = await startGame(user._id, 'mines', { amount: 50, mines: 3 });
  console.log('mines session', mines.status, mines.sessionId);

  const after = await applyAction(user._id, mines.sessionId, {
    action: 'reveal',
    index: 0,
  });
  console.log('mines action', after.status, 'balance', after.balance);

  const token = signToken(user._id.toString());
  console.log('token ok', Boolean(token));
  console.log('SMOKE_OK');

  await mongoose.disconnect();
  await mongod.stop();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
