const { buildDeck, handTotal, roundMoney, requireRng } = require('./helpers');

function publicState(secret, status) {
  return {
    status,
    player: secret.player,
    playerTotal: handTotal(secret.player),
    dealer: secret.dealerVisible
      ? secret.dealer
      : [secret.dealer[0], { rank: '?', suit: '?', code: 'back' }],
    dealerTotal: secret.dealerVisible ? handTotal(secret.dealer) : null,
    isBlackjack: secret.isBlackjack,
  };
}

function settle(secret, amount) {
  const playerTotal = handTotal(secret.player);
  const dealerTotal = handTotal(secret.dealer);
  secret.dealerVisible = true;

  let multiplier = 0;
  let outcome = 'lose';

  if (secret.isBlackjack && handTotal(secret.dealer) !== 21) {
    multiplier = 2.5;
    outcome = 'blackjack';
  } else if (playerTotal > 21) {
    multiplier = 0;
    outcome = 'bust';
  } else if (dealerTotal > 21 || playerTotal > dealerTotal) {
    multiplier = 2;
    outcome = 'win';
  } else if (playerTotal === dealerTotal) {
    multiplier = 1;
    outcome = 'push';
  } else {
    multiplier = 0;
    outcome = 'lose';
  }

  const payout = roundMoney(amount * multiplier);
  return {
    status: 'completed',
    secret,
    state: { ...publicState(secret, 'completed'), outcome },
    multiplier,
    payout,
    won: payout > amount,
  };
}

function dealerPlay(secret) {
  while (handTotal(secret.dealer) < 17) {
    secret.dealer.push(secret.deck.pop());
  }
  secret.dealerVisible = true;
}

function start(amount, options = {}) {
  const deck = buildDeck(requireRng(options));
  const player = [deck.pop(), deck.pop()];
  const dealer = [deck.pop(), deck.pop()];
  const secret = {
    deck,
    player,
    dealer,
    dealerVisible: false,
    isBlackjack: handTotal(player) === 21,
    doubled: false,
  };

  if (secret.isBlackjack) {
    return settle(secret, amount);
  }

  return {
    status: 'active',
    secret,
    state: publicState(secret, 'active'),
    multiplier: 0,
    payout: 0,
    won: false,
  };
}

function action(session, payload = {}) {
  if (session.status !== 'active') {
    const err = new Error('Session is not active');
    err.status = 400;
    throw err;
  }

  const move = payload.action || payload.type;
  const secret = session.secret;
  const amount = session.amount;

  if (move === 'hit') {
    secret.player.push(secret.deck.pop());
    if (handTotal(secret.player) > 21) {
      return settle(secret, amount);
    }
    return {
      status: 'active',
      secret,
      state: publicState(secret, 'active'),
      multiplier: 0,
      payout: 0,
      won: false,
    };
  }

  if (move === 'stand') {
    dealerPlay(secret);
    return settle(secret, amount);
  }

  if (move === 'double') {
    if (secret.player.length !== 2 || secret.doubled) {
      const err = new Error('Double only allowed on first two cards');
      err.status = 400;
      throw err;
    }
    secret.doubled = true;
    secret.player.push(secret.deck.pop());
    if (handTotal(secret.player) <= 21) {
      dealerPlay(secret);
    }
    const result = settle(secret, amount * 2);
    // Double consumes extra stake; caller credits payout for 2x amount.
    // Mark extraDebit so orchestrator can debit the second half.
    result.extraDebit = amount;
    result.state.doubled = true;
    return result;
  }

  const err = new Error('Invalid blackjack action (hit|stand|double)');
  err.status = 400;
  throw err;
}

module.exports = { start, action };
