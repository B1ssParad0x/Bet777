const { roundMoney, requireRng } = require('./helpers');

const THEME_FOR = {
  'gates-of-olympus': 'thunder-summit',
  'sugar-rush': 'candy-cluster',
  'sweet-bonanza': 'dessert-drop',
  'fruit-party': 'fruit-frenzy',
};

const THEMES = {
  'lucky-777': ['cherry', 'lemon', 'bell', 'bar', 'seven', 'king', 'ace', 'scatter'],
  'fruit-frenzy': ['cherry', 'lemon', 'orange', 'grape', 'watermelon', 'pineapple', 'wild', 'scatter'],
  'candy-cluster': ['gumdrop', 'heart', 'star', 'wrapped', 'lollipop', 'wild', 'scatter'],
  'dessert-drop': ['cookie', 'cake', 'sundae', 'pretzel', 'donut', 'wild', 'scatter'],
  'thunder-summit': ['gem_blue', 'gem_amber', 'gem_violet', 'helm', 'laurel', 'wild', 'scatter'],
};

function payTable(symbol) {
  if (symbol === 'seven' || symbol === 'wild') return 25;
  if (symbol === 'scatter') return 10;
  if (['king', 'ace', 'pineapple', 'helm'].includes(symbol)) return 8;
  return 3;
}

function spinReels(symbols, rng) {
  const grid = [];
  for (let row = 0; row < 3; row += 1) {
    const line = [];
    for (let col = 0; col < 5; col += 1) {
      line.push(symbols[rng.nextInt(symbols.length)]);
    }
    grid.push(line);
  }
  return grid;
}

function evaluate(grid, amount) {
  let multiplier = 0;
  const wins = [];

  // Middle row payline
  const mid = grid[1];
  if (mid[0] === mid[1] && mid[1] === mid[2]) {
    let count = 3;
    while (count < 5 && mid[count] === mid[0]) count += 1;
    const m = payTable(mid[0]) * (count === 5 ? 3 : count === 4 ? 2 : 1);
    multiplier += m;
    wins.push({ line: 'mid', symbol: mid[0], count, multiplier: m });
  }

  // Scatter anywhere
  const flat = grid.flat();
  const scatters = flat.filter((s) => s === 'scatter').length;
  if (scatters >= 3) {
    const m = scatters * 2;
    multiplier += m;
    wins.push({ line: 'scatter', count: scatters, multiplier: m });
  }

  return {
    multiplier: roundMoney(multiplier),
    payout: roundMoney(amount * multiplier),
    wins,
  };
}

function start(amount, options = {}, gameId = 'lucky-777') {
  const rng = requireRng(options);
  const theme = THEME_FOR[gameId] || gameId;
  const symbols = THEMES[theme] || THEMES['lucky-777'];
  const grid = spinReels(symbols, rng);
  const { multiplier, payout, wins } = evaluate(grid, amount);

  return {
    status: 'completed',
    secret: {},
    state: { grid, wins, theme: gameId },
    multiplier,
    payout,
    won: payout > 0,
  };
}

function action() {
  const err = new Error('Slots resolve on start; no further actions');
  err.status = 400;
  throw err;
}

module.exports = { start, action, THEMES };
