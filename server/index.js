/**
 * Bet777 — Express server entry point
 * Serves API routes for auth, wallet, games, bets, and users.
 */

const express = require('express');
const app = express();

// TODO: middleware (cors, json, auth)
// TODO: mount routes
// TODO: connect MongoDB

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Bet777 server placeholder on port ${PORT}`);
});
