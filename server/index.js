/**
 * Bet777 — Express server entry point
 * Serves API routes for auth, wallet, games, bets, and users.
 */

require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./config/db');

const authRoutes = require('./routes/auth');
const walletRoutes = require('./routes/wallet');
const gamesRoutes = require('./routes/games');
const betsRoutes = require('./routes/bets');
const usersRoutes = require('./routes/users');
const fairnessRoutes = require('./routes/fairness');

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());
app.use(morgan('dev'));
app.use('/assets', express.static(path.join(__dirname, '..', 'assets')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'bet777-server' });
});

app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/games', gamesRoutes);
app.use('/api/bets', betsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/fairness', fairnessRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) {
    console.error(err);
  }
  res.status(status).json({
    error: err.message || 'Server error',
  });
});

const PORT = process.env.PORT || 5000;

async function ensureGamesSeeded() {
  const Game = require('./models/Game');
  const count = await Game.countDocuments();
  if (count === 0) {
    const { GAMES } = require('./seed/games');
    await Game.insertMany(GAMES);
    console.log(`Auto-seeded ${GAMES.length} games`);
  }
}

async function start() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not set');
  }
  await connectDB();
  await ensureGamesSeeded();
  app.listen(PORT, () => {
    console.log(`Bet777 server listening on port ${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
