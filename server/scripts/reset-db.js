/**
 * Point the app at the bet777 database, drop Atlas sample datasets,
 * and wipe player documents so only the game catalog remains.
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { seedGames } = require('../seed/games');

const PLAYER_COLLECTIONS = ['users', 'bets', 'gamesessions', 'transactions', 'seedarchives'];

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not set in server/.env');
  }
  if (!process.env.MONGODB_URI.includes('/bet777')) {
    throw new Error('MONGODB_URI must use the bet777 database, for example ...mongodb.net/bet777?retryWrites=true');
  }

  await connectDB();
  const admin = mongoose.connection.db.admin();
  const { databases } = await admin.listDatabases();

  for (const entry of databases) {
    if (entry.name.startsWith('sample_')) {
      await mongoose.connection.client.db(entry.name).dropDatabase();
      console.log('Dropped sample database:', entry.name);
    }
  }

  const bet = mongoose.connection.db;
  const existing = new Set((await bet.listCollections().toArray()).map(c => c.name));
  for (const name of PLAYER_COLLECTIONS) {
    if (existing.has(name)) {
      await bet.collection(name).deleteMany({});
      console.log('Cleared', name);
    }
  }

  await bet.collection('games').deleteMany({});
  await seedGames();
  console.log('MongoDB ready: database bet777, game catalog only');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
