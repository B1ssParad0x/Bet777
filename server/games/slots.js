const { roundMoney, requireRng } = require('./helpers');

const THEME_FOR = {
  'gates-of-olympus': 'thunder-summit',
  'sugar-rush': 'candy-cluster',
  'sweet-bonanza': 'dessert-drop',
  'fruit-party': 'fruit-frenzy',
};

const THEMES = {
  'lucky-777': ['clover', 'horseshoe', 'bell', 'bar', 'seven', 'king', 'ace', 'scatter'],
  'fruit-frenzy': ['cherry', 'lemon', 'peach', 'blueberry', 'watermelon', 'pineapple', 'kiwi', 'scatter'],
  'candy-cluster': ['gumdrop', 'gummy_heart', 'gummy_star', 'wrapped_candy', 'candy_cane', 'jelly_cube', 'scatter'],
  'dessert-drop': ['cookie', 'cake', 'sundae', 'pretzel', 'donut', 'cupcake', 'scatter'],
  'thunder-summit': ['gem_blue', 'gem_amber', 'gem_violet', 'helm', 'laurel', 'bolt', 'scatter'],
};

//This is kinda lowkey hacky but hey, it works.

function payTable(symbol) {
  if (symbol === 'seven' || symbol === 'bolt') return 25;
  if (symbol === 'scatter') return 10;
  if (['king', 'ace', 'pineapple', 'helm', 'cake', 'gummy_star'].includes(symbol)) return 8;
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
  const spinCount = flat.filter((s) => s === 'scatter').length;
  if (spinCount >= 3) {
    const m = spinCount * 2;
    multiplier += m;
    wins.push({ line: 'scatter', count: spinCount, multiplier: m });
  } else if (mid[0] === mid[1] && mid[0] !== mid[2]) {
    // Two matching leading symbols return half the stake
    multiplier += 0.5;
    wins.push({ line: 'pair', symbol: mid[0], count: 2, multiplier: 0.5 });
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
    state: { grid, wins, theme },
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
