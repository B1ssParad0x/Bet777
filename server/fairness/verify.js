/**
 * Recompute a round from revealed seeds and compare it to the stored bet.
 */

const { FairRng, sha256Hex, ALGORITHM } = require('./rng');
const { getEngine } = require('../games');

function replay(gameId, amount, params, actions, rng) {
  const engine = getEngine(gameId);
  let result = engine.start(amount, { ...params, rng }, gameId);
  const view = {
    status: result.status,
    amount,
    secret: result.secret,
    rng,
  };

  for (const step of actions || []) {
    if (result.status !== 'active') break;
    view.status = result.status;
    view.secret = result.secret;
    view.amount = amount + (result.extraDebit || 0);
    if (result.extraDebit) amount += result.extraDebit;
    result = engine.action(view, step);
  }

  return result;
}

function verifyRound({
  serverSeed,
  clientSeed,
  nonce,
  gameId,
  amount,
  initialAmount,
  params = {},
  actions = [],
  expected,
}) {
  const serverSeedHash = sha256Hex(serverSeed);
  if (expected?.serverSeedHash && expected.serverSeedHash !== serverSeedHash) {
    return {
      ok: false,
      algorithm: ALGORITHM,
      serverSeedHash,
      reason: 'Server seed does not match the published hash',
    };
  }

  const stake = initialAmount != null ? Number(initialAmount) : Number(amount);
  const rng = new FairRng({ serverSeed, clientSeed, nonce, gameId, cursor: 0 });
  const result = replay(gameId, stake, params, actions, rng);

  const matches = !expected
    || (
      Number(expected.multiplier) === Number(result.multiplier)
      && Number(expected.payout) === Number(result.payout)
      && Boolean(expected.won) === Boolean(result.won)
    );

  return {
    ok: matches,
    algorithm: ALGORITHM,
    serverSeedHash,
    clientSeed,
    nonce: Number(nonce),
    gameId,
    multiplier: result.multiplier,
    payout: result.payout,
    won: Boolean(result.won),
    status: result.status,
    state: result.state,
    cursor: rng.cursor,
  };
}

module.exports = { verifyRound, replay };
