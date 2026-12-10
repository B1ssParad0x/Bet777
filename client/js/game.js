/*
  Bet777 game stage controller.
  Every outcome is decided on the Express server (/api/games/:id/start & /sessions/:id/action),
  then animated with the artwork and sound effects in /assets.
*/

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, Snd.anim() ? ms : 0));

const say = (t, c) => {
  $('msg').textContent = t;
  $('msg').className = 'msg ' + (c || '');
};

let sessionId = null;
let busy = false;

function amount() {
  const a = +(+$('amt').value).toFixed(2);
  if (!(a >= 1)) {
    say('Minimum bet is $1.00.', 'loss');
    return 0;
  }
  return a;
}

function remember(id) {
  DB.set('recent', [id, ...DB.get('recent', []).filter(x => x !== id)].slice(0, 12));
}

function settle(res, { silentLose = false } = {}) {
  if (res.balance != null) showBalance(res.balance);
  if (res.status === 'completed') {
    sessionId = null;
    $('go').hidden = false;
    $('cash').hidden = true;
    const stake = res.bet?.amount ?? +$('amt').value;
    if (res.payout > stake || (res.won && res.payout > 0)) {
      Snd.win(res.multiplier >= 5);
      say(`You won $${fmt(res.payout)} (x${Number(res.multiplier).toFixed(2)})`, 'win');
    } else if (res.payout > 0) {
      Snd.fx('chip', 0.7);
      say(`Returned $${fmt(res.payout)} (x${Number(res.multiplier).toFixed(2)})`, '');
    } else {
      if (!silentLose) Snd.lose();
      say('No win this round.', 'loss');
    }
    return;
  }
  say('');
}

async function play(body) {
  Snd.bet();
  const res = await api('/api/games/' + G.id + '/start', { method: 'POST', body });
  if (res.error) {
    say(res.error, 'loss');
    Snd.lose();
    return null;
  }
  sessionId = res.sessionId;
  if (res.balance != null) showBalance(res.balance);
  return res;
}

async function act(body) {
  const res = await api('/api/games/sessions/' + sessionId + '/action', { method: 'POST', body });
  if (res.error) {
    say(res.error, 'loss');
    return null;
  }
  if (res.balance != null) showBalance(res.balance);
  return res;
}

const PLINKO_TABLES = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5, 1, 1.1, 2.1, 5.6],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5, 1, 1.1, 1.2, 1.4, 1.4, 2, 9, 16],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000],
  },
};

const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const SLOT_THEME_MAP = {
  'gates-of-olympus': 'thunder-summit',
  'sugar-rush': 'candy-cluster',
  'sweet-bonanza': 'dessert-drop',
  'fruit-party': 'fruit-frenzy',
};

const SLOT_SYMBOLS = {
  'lucky-777': ['clover', 'horseshoe', 'bell', 'bar', 'seven', 'king', 'ace', 'scatter'],
  'fruit-frenzy': ['cherry', 'lemon', 'peach', 'blueberry', 'watermelon', 'pineapple', 'kiwi', 'scatter'],
  'candy-cluster': ['gumdrop', 'gummy_heart', 'gummy_star', 'wrapped_candy', 'candy_cane', 'jelly_cube', 'scatter'],
  'dessert-drop': ['cookie', 'cake', 'sundae', 'pretzel', 'donut', 'cupcake', 'scatter'],
  'thunder-summit': ['gem_blue', 'gem_amber', 'gem_violet', 'helm', 'laurel', 'bolt', 'scatter'],
};

const CASE_PRIZES = [
  { id: 'coins', name: 'Coin Pouch', rarity: 'common', img: '/assets/cases/prize_coins.svg', multiplier: 0.5 },
  { id: 'ring', name: 'Signet Ring', rarity: 'uncommon', img: '/assets/cases/prize_ring.svg', multiplier: 1.5 },
  { id: 'trophy', name: 'Gold Trophy', rarity: 'rare', img: '/assets/cases/prize_trophy.svg', multiplier: 3 },
  { id: 'crown', name: 'Royal Crown', rarity: 'epic', img: '/assets/cases/prize_crown.svg', multiplier: 8 },
  { id: 'legendary_chest', name: 'Diamond Vault', rarity: 'legendary', img: '/assets/cases/prize_diamond.svg', multiplier: 25 },
];

const HOPPER_LADDER = [1.1, 1.25, 1.45, 1.7, 2.1, 2.6, 3.3, 4.2, 5.5, 7.5];

const games = {
  /* ---------- DICE ---------- */
  dice() {
    let over = true;
    let t = 50;
    $('opts').innerHTML = `<label>Roll <select id="dir"><option value="o">Over</option><option value="u">Under</option></select> <b id="tv">50</b></label><input type="range" id="tg" min="2" max="98" value="50"><p id="info" style="color:var(--mute);margin-top:8px"></p>`;
    $('stage').innerHTML = `
      <div class="dice-pair" id="dpair">
        <img id="d1" src="/assets/dice/die_3.svg" alt="Die 1">
        <img id="d2" src="/assets/dice/die_4.svg" alt="Die 2">
      </div>
      <div class="big-n" id="roll">50.00</div>
      <div class="trk" id="trk"><span class="trk-pin" id="tpin" style="left:50%"></span></div>`;

    const upd = () => {
      t = +$('tg').value;
      over = $('dir').value === 'o';
      $('tv').textContent = t;
      const ch = over ? 100 - t : t;
      $('info').textContent = `Win chance ${ch.toFixed(0)}% · Payout x${(0.99 / (ch / 100)).toFixed(2)}`;
      $('trk').style.background = over ? 'var(--g2)' : 'var(--red)';
      $('trk').style.setProperty('--left', over ? 'var(--red)' : 'var(--g2)');
      $('trk').style.setProperty('--t', t + '%');
    };
    $('tg').oninput = $('dir').onchange = () => {
      upd();
      Snd.play(420 + t * 3, 0.04);
    };
    upd();

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      say('Rolling…');
      Snd.fx('dice', 0.9);
      $('dpair').classList.add('rolling');

      const res = await play({ amount: a, target: t, condition: over ? 'over' : 'under' });
      if (!res) {
        $('dpair').classList.remove('rolling');
        busy = false;
        return;
      }

      if (Snd.anim()) {
        for (let i = 0; i < 6; i += 1) {
          $('d1').src = `/assets/dice/die_${1 + ((Math.random() * 6) | 0)}.svg`;
          $('d2').src = `/assets/dice/die_${1 + ((Math.random() * 6) | 0)}.svg`;
          $('roll').textContent = (Math.random() * 100).toFixed(2);
          await wait(55);
        }
      }
      $('dpair').classList.remove('rolling');

      const r = Number(res.state.roll);
      const face1 = Math.min(6, Math.max(1, Math.ceil((r / 100) * 6)));
      const face2 = Math.min(6, Math.max(1, ((Math.round(r) % 6) + 1)));
      $('d1').src = `/assets/dice/die_${face1}.svg`;
      $('d2').src = `/assets/dice/die_${face2}.svg`;
      $('roll').textContent = r.toFixed(2);
      $('roll').style.color = res.won ? 'var(--g1)' : 'var(--red)';
      $('tpin').style.left = `${Math.min(99, Math.max(1, r))}%`;

      busy = false;
      settle(res);
    };
  },

  /* ---------- MINES ---------- */
  mines() {
    let live = false;
    $('opts').innerHTML = `<label for="mc">Mines</label><select id="mc">${[1, 3, 5, 10, 15, 24].map(n => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select>`;

    const draw = (state, justRevealed = -1) => {
      const revealed = new Set((state && state.revealed) || []);
      const mines = new Set((state && state.minePositions) || []);
      const done = state && state.status === 'completed';
      const mult = Number((state && state.multiplier) || 1).toFixed(2);
      $('stage').innerHTML = `
        <div class="big-n" style="font-size:2.6rem" id="mm">x${mult}</div>
        <div class="mines ${state && state.hit ? 'shake' : ''}" id="mgrid">${[...Array(25)].map((_, i) => {
          let plate = '/assets/mines/tile_hidden.svg';
          let icon = '';
          let cls = 'tile';
          if (mines.has(i)) {
            plate = '/assets/mines/tile_mine.svg';
            icon = i === justRevealed ? '/assets/mines/explosion.svg' : '/assets/mines/mine.svg';
            cls += ' bomb revealed';
          } else if (revealed.has(i)) {
            plate = '/assets/mines/tile_safe.svg';
            icon = '/assets/mines/gem.svg';
            cls += ' gem revealed';
          }
          const disabled = !live || revealed.has(i) || done ? 'disabled' : '';
          return `<button type="button" class="${cls}" data-i="${i}" ${disabled}><img class="tile-plate" src="${plate}" alt="">${icon ? `<img class="tile-icon" src="${icon}" alt="">` : ''}</button>`;
        }).join('')}</div>`;
      $('stage').querySelectorAll('.tile').forEach(b => {
        b.onclick = () => pick(+b.dataset.i);
      });
    };

    async function pick(i) {
      if (!live || busy) return;
      busy = true;
      const res = await act({ action: 'reveal', index: i });
      busy = false;
      if (!res) return;
      live = res.status === 'active';
      draw({ ...res.state, status: res.status }, i);
      if (!live) {
        $('go').hidden = false;
        $('cash').hidden = true;
        $('mc').disabled = false;
        if (res.state.hit) Snd.fx('boom', 0.95);
        settle(res, { silentLose: Boolean(res.state.hit) });
      } else {
        Snd.fx('flip', 0.8);
        Snd.play(520 + (res.state.safeRevealed || 1) * 45, 0.08);
        say(`Safe! Cash out now for x${Number(res.state.multiplier).toFixed(2)}`);
      }
    }

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a, mines: +$('mc').value });
      busy = false;
      if (!res) return;
      live = true;
      say('Pick a tile. Cash out anytime.');
      draw({ ...res.state, status: res.status });
      $('go').hidden = true;
      $('cash').hidden = false;
      $('mc').disabled = true;
    };

    $('cash').onclick = async () => {
      if (!live || busy) return;
      busy = true;
      const res = await act({ action: 'cashout' });
      busy = false;
      if (!res) return;
      live = false;
      draw({ ...res.state, status: res.status });
      $('go').hidden = false;
      $('cash').hidden = true;
      $('mc').disabled = false;
      settle(res);
    };

    draw(null);
  },

  /* ---------- CRASH ---------- */
  crash() {
    let timer = null;
    let m = 1;
    let live = false;

    $('stage').innerHTML = `
      <div class="crash-arena" id="carena">
        <div class="crash-sky">
          <img class="star" src="/assets/crash/star.svg" style="left:14%;top:18%" alt="">
          <img class="star" src="/assets/crash/star.svg" style="left:46%;top:12%" alt="">
          <img class="star" src="/assets/crash/star.svg" style="left:72%;top:34%" alt="">
          <img class="star" src="/assets/crash/star.svg" style="left:28%;top:62%" alt="">
        </div>
        <img class="crash-planet" src="/assets/crash/planet.svg" alt="">
        <img class="crash-ship" id="cship" src="/assets/crash/rocket.svg" alt="Rocket">
        <div class="crash-mult" id="cm">1.00x</div>
      </div>`;

    const positionShip = (mult) => {
      const pct = Math.min(1, Math.log(Math.max(1, mult)) / Math.log(12));
      $('cship').style.left = `${10 + pct * 68}%`;
      $('cship').style.bottom = `${12 + pct * 64}%`;
    };

    const stop = () => {
      clearTimeout(timer);
      live = false;
      $('cship').classList.remove('flying');
      $('go').hidden = false;
      $('cash').hidden = true;
    };

    async function step() {
      if (!live) return;
      m = +(m * 1.022).toFixed(2);
      const res = await act({ action: 'tick', multiplier: m });
      if (!res || !live) return;
      if (res.status === 'completed') {
        stop();
        const cp = Number(res.state.crashPoint || m);
        $('cship').src = '/assets/crash/explosion.svg';
        $('carena').classList.add('shake');
        setTimeout(() => $('carena').classList.remove('shake'), 420);
        $('cm').textContent = cp.toFixed(2) + 'x';
        $('cm').style.color = 'var(--red)';
        Snd.fx('boom', 0.9);
        settle(res, { silentLose: true });
        return;
      }
      $('cm').textContent = m.toFixed(2) + 'x';
      positionShip(m);
      Snd.play(260 + Math.min(700, m * 55), 0.04);
      timer = setTimeout(step, 95);
    }

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a });
      busy = false;
      if (!res) return;
      m = 1;
      live = true;
      $('cship').src = '/assets/crash/rocket.svg';
      $('cship').classList.add('flying');
      positionShip(1);
      $('cm').style.color = '';
      $('cm').textContent = '1.00x';
      $('go').hidden = true;
      $('cash').hidden = false;
      say('Climbing! Cash out before it explodes.');
      timer = setTimeout(step, 95);
    };

    $('cash').onclick = async () => {
      if (!live) return;
      live = false;
      clearTimeout(timer);
      const at = Math.max(1.01, m);
      const res = await act({ action: 'cashout', multiplier: +at.toFixed(2) });
      stop();
      if (!res) return;
      if (!res.won) {
        $('cship').src = '/assets/crash/explosion.svg';
        Snd.fx('boom', 0.9);
      }
      $('cm').textContent = Number(res.multiplier || res.state.crashPoint || at).toFixed(2) + 'x';
      $('cm').style.color = res.won ? 'var(--g1)' : 'var(--red)';
      settle(res, { silentLose: !res.won });
    };
  },

  /* ---------- BLACKJACK ---------- */
  blackjack() {
    const renderCards = (list) => (list || []).map((c, idx) => {
      const code = !c || c.code === 'back' || c.rank === '?' ? 'back' : c.code;
      return `<img class="bj-card" style="animation-delay:${idx * 70}ms" src="/assets/cards/${code}.svg" alt="${code}">`;
    }).join('');

    const outcomeLabel = {
      blackjack: 'Blackjack! Pays 2.5x',
      win: 'Dealer beat — You win!',
      push: 'Push — Stake returned',
      bust: 'Bust — Over 21',
      lose: 'Dealer wins',
    };

    const paint = (state) => {
      if (!state) {
        $('stage').innerHTML = `
          <div class="bj-table">
            <div class="bj-hand"><div class="bj-label">Dealer</div><div class="bj-cards"><img class="bj-card" src="/assets/cards/back.svg" alt=""><img class="bj-card" src="/assets/cards/back.svg" alt=""></div></div>
            <div class="bj-hand"><div class="bj-label">Your hand</div><p style="color:var(--mute)">Place a bet to deal.</p></div>
          </div>`;
        return;
      }
      $('stage').innerHTML = `
        <div class="bj-table">
          <div class="bj-hand">
            <div class="bj-label">Dealer ${state.dealerTotal == null ? '' : `<span class="bj-score">${state.dealerTotal}</span>`}</div>
            <div class="bj-cards">${renderCards(state.dealer)}</div>
          </div>
          ${state.outcome ? `<div><span class="bj-banner ${state.outcome === 'win' || state.outcome === 'blackjack' ? 'win' : state.outcome === 'push' ? '' : 'loss'}">${outcomeLabel[state.outcome] || state.outcome}</span></div>` : ''}
          <div class="bj-hand">
            <div class="bj-label">You <span class="bj-score">${state.playerTotal}</span></div>
            <div class="bj-cards">${renderCards(state.player)}</div>
          </div>
        </div>`;
    };

    const controls = (active, canDouble = true) => {
      $('opts').innerHTML = active
        ? `<div style="display:flex;gap:8px;margin-top:12px">
            <button type="button" class="btn" style="flex:1;margin:0" id="hit">Hit</button>
            <button type="button" class="btn dark" style="flex:1;margin:0" id="stand">Stand</button>
            <button type="button" class="btn dark" style="flex:1;margin:0" id="double" ${canDouble ? '' : 'disabled'}>Double</button>
          </div>`
        : '';
      if (!active) return;
      $('hit').onclick = () => move('hit');
      $('stand').onclick = () => move('stand');
      $('double').onclick = () => move('double');
    };

    async function move(action) {
      if (busy) return;
      busy = true;
      Snd.fx('card', 0.85);
      const res = await act({ action });
      busy = false;
      if (!res) return;
      paint(res.state);
      const active = res.status === 'active';
      controls(active, (res.state.player || []).length === 2);
      $('go').hidden = active;
      if (!active) settle(res);
    }

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      Snd.fx('shuffle', 0.7);
      const res = await play({ amount: a });
      busy = false;
      if (!res) return;
      Snd.fx('card', 0.85);
      paint(res.state);
      const active = res.status === 'active';
      $('go').hidden = active;
      controls(active, true);
      if (!active) settle(res);
      else say('Hit, stand, or double down.');
    };

    paint(null);
  },

  /* ---------- PLINKO ---------- */
  plinko() {
    $('opts').innerHTML = `
      <label for="rows">Rows</label>
      <select id="rows"><option value="8">8</option><option value="12" selected>12</option><option value="16">16</option></select>
      <label for="risk">Risk</label>
      <select id="risk"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select>`;

    const W = 560;
    const H = 360;

    const buildBoard = () => {
      const rows = +$('rows').value;
      const risk = $('risk').value;
      const table = PLINKO_TABLES[risk][rows];
      const topY = 34;
      const rowGap = (H - 64) / rows;
      const colGap = Math.min(34, (W - 80) / (rows + 2));

      let pegs = '';
      for (let r = 0; r < rows; r += 1) {
        const count = r + 3;
        const y = topY + r * rowGap;
        const startX = W / 2 - ((count - 1) * colGap) / 2;
        for (let c = 0; c < count; c += 1) {
          pegs += `<circle cx="${(startX + c * colGap).toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="#cbd5e1" opacity="0.85"/>`;
        }
      }

      $('stage').innerHTML = `
        <div class="plinko-wrap">
          <svg class="plinko-svg" viewBox="0 0 ${W} ${H}">
            ${pegs}
            <circle id="pball" cx="${W / 2}" cy="14" r="9" fill="#facc15" stroke="#fff" stroke-width="2" opacity="0"/>
          </svg>
          <div class="plinko-buckets" id="pbuckets" style="grid-template-columns:repeat(${table.length},1fr)">
            ${table.map((m, idx) => {
              const cls = m >= 10 ? 'hi' : m >= 1.5 ? 'mid' : 'low';
              return `<div class="plinko-bucket ${cls}" data-b="${idx}">${m}x</div>`;
            }).join('')}
          </div>
        </div>`;

      return { rows, rowGap, colGap, topY, table };
    };

    let geom = buildBoard();
    $('rows').onchange = $('risk').onchange = () => { geom = buildBoard(); };

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      geom = buildBoard();
      const res = await play({ amount: a, rows: +$('rows').value, risk: $('risk').value });
      if (!res) {
        busy = false;
        return;
      }

      const ball = $('pball');
      ball.setAttribute('opacity', '1');
      let offset = 0;
      const path = res.state.path || [];

      if (Snd.anim()) {
        for (let r = 0; r < path.length; r += 1) {
          offset += path[r] === 'R' ? 0.5 : -0.5;
          const x = W / 2 + offset * geom.colGap * 2;
          const y = geom.topY + (r + 0.65) * geom.rowGap;
          ball.setAttribute('cx', x.toFixed(1));
          ball.setAttribute('cy', y.toFixed(1));
          Snd.play(380 + r * 28, 0.035);
          await wait(55);
        }
      } else {
        offset = (res.state.slot - path.length / 2);
        ball.setAttribute('cx', (W / 2 + offset * geom.colGap).toFixed(1));
        ball.setAttribute('cy', (H - 14).toFixed(1));
      }

      const bucket = $('pbuckets').querySelector(`[data-b="${res.state.slot}"]`);
      if (bucket) bucket.classList.add('hit');
      busy = false;
      settle(res);
    };
  },

  /* ---------- ROULETTE ---------- */
  roulette() {
    let rotation = 0;
    $('opts').innerHTML = `
      <label for="bt">Bet type</label>
      <select id="bt">
        <option value="color">Color (2x)</option>
        <option value="parity">Even / Odd (2x)</option>
        <option value="number">Single Number (36x)</option>
      </select>
      <div class="roulette-picks" id="rpicks"></div>
      <input id="bv" value="red" hidden>`;

    const drawPicks = () => {
      const bt = $('bt').value;
      if (bt === 'color') {
        $('bv').value = 'red';
        $('rpicks').innerHTML = `
          <button type="button" class="red on" data-v="red">Red</button>
          <button type="button" class="black" data-v="black">Black</button>`;
      } else if (bt === 'parity') {
        $('bv').value = 'even';
        $('rpicks').innerHTML = `
          <button type="button" class="on" data-v="even">Even</button>
          <button type="button" data-v="odd">Odd</button>`;
      } else {
        $('bv').value = '7';
        $('rpicks').innerHTML = `<input id="rnum" type="number" min="0" max="36" value="7" style="width:100%">`;
        $('rnum').oninput = () => { $('bv').value = $('rnum').value; };
        return;
      }
      $('rpicks').querySelectorAll('button').forEach(b => {
        b.onclick = () => {
          $('bv').value = b.dataset.v;
          $('rpicks').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        };
      });
    };
    $('bt').onchange = drawPicks;
    drawPicks();

    $('stage').innerHTML = `
      <div class="roulette-stage">
        <div class="wheel-box">
          <img class="wheel-pin" src="/assets/roulette/marker.svg" alt="">
          <img class="wheel-img" id="rwheel" src="/assets/roulette/wheel.svg" alt="Roulette wheel">
        </div>
        <div class="big-n" style="font-size:2.4rem" id="pocket">Spin the wheel</div>
      </div>`;

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const betType = $('bt').value;
      const value = betType === 'number' ? Number($('bv').value) : $('bv').value.trim();
      say('Spinning…');
      const res = await play({ amount: a, betType, value });
      if (!res) {
        busy = false;
        return;
      }

      const idx = Math.max(0, WHEEL_ORDER.indexOf(res.state.result));
      const sliceDeg = 360 / 37;
      const targetAngle = (360 - idx * sliceDeg) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = ((targetAngle - currentMod) + 360) % 360;
      rotation += (Snd.anim() ? 1440 : 0) + delta;

      $('rwheel').style.transition = Snd.anim() ? 'transform 1.8s cubic-bezier(.12,.82,.18,1)' : 'none';
      $('rwheel').style.transform = `rotate(${rotation}deg)`;

      if (Snd.anim()) {
        for (let i = 0; i < 10; i += 1) {
          Snd.fx('chip', 0.35);
          await wait(165);
        }
        await wait(200);
      }

      const col = res.state.color;
      $('pocket').textContent = `${res.state.result} · ${col.toUpperCase()}`;
      $('pocket').style.color = col === 'red' ? '#f87171' : col === 'green' ? '#34d399' : '#e2e8f0';
      busy = false;
      settle(res);
    };
  },

  /* ---------- SLOTS ---------- */
  slots() {
    const theme = SLOT_THEME_MAP[G.id] || (SLOT_SYMBOLS[G.id] ? G.id : 'lucky-777');
    const pool = SLOT_SYMBOLS[theme];
    const symImg = s => `/assets/slots/${theme}/${s}.svg`;

    const paintGrid = (grid, spinningCols = new Set(), winRow = false, scatterWin = false) => {
      $('sgrid').innerHTML = grid.map((row, r) => row.map((sym, c) => {
        const isSpin = spinningCols.has(c);
        const isWin = !isSpin && ((winRow && r === 1) || (scatterWin && sym === 'scatter'));
        return `<div class="slot-cell ${isSpin ? 'spinning' : ''} ${isWin ? 'win-cell' : ''}"><img src="${symImg(sym)}" alt="${sym}"></div>`;
      }).join('')).join('');
    };

    const initial = [0, 1, 2].map(r => [0, 1, 2, 3, 4].map(c => pool[(r * 5 + c) % pool.length]));
    $('stage').innerHTML = `
      <div class="slot-cabinet">
        <div class="slot-grid" id="sgrid"></div>
      </div>
      <p id="swin" style="color:var(--mute);font-weight:600">Match 3+ on the center payline or land 3+ scatters anywhere.</p>`;
    paintGrid(initial);

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      $('swin').textContent = 'Spinning reels…';
      const res = await play({ amount: a });
      if (!res) {
        busy = false;
        return;
      }

      const finalGrid = res.state.grid;
      if (Snd.anim()) {
        const spinning = new Set([0, 1, 2, 3, 4]);
        for (let col = 0; col < 5; col += 1) {
          for (let tick = 0; tick < 3; tick += 1) {
            const temp = [0, 1, 2].map(r => [0, 1, 2, 3, 4].map(c => (
              spinning.has(c) ? pool[(Math.random() * pool.length) | 0] : finalGrid[r][c]
            )));
            paintGrid(temp, spinning);
            await wait(55);
          }
          spinning.delete(col);
          Snd.fx('flip', 0.65);
        }
      }

      const wins = res.state.wins || [];
      const rowWin = wins.some(w => w.line === 'mid' || w.line === 'pair');
      const scatWin = wins.some(w => w.line === 'scatter');
      paintGrid(finalGrid, new Set(), rowWin, scatWin);

      $('swin').textContent = wins.length
        ? wins.map(w => w.line === 'scatter' ? `${w.count} Scatters (x${w.multiplier})` : `${w.count}× ${(w.symbol || '').replace('_', ' ')} (x${w.multiplier})`).join(' + ')
        : 'No winning payline — spin again!';

      busy = false;
      settle(res);
    };
  },

  /* ---------- CASE OPENING ---------- */
  cases() {
    const byId = id => CASE_PRIZES.find(p => p.id === id) || CASE_PRIZES[0];

    const renderIdle = () => {
      $('stage').innerHTML = `
        <img id="cbox" src="/assets/cases/case_closed.svg" style="width:128px;height:128px" alt="Case">
        <div class="case-window"><div class="case-strip" id="cstrip">${
          [...Array(12)].map((_, i) => {
            const p = CASE_PRIZES[i % CASE_PRIZES.length];
            return `<div class="case-item r-${p.rarity}"><img src="${p.img}" alt=""><small>x${p.multiplier}</small></div>`;
          }).join('')
        }</div></div>
        <p id="cdesc" style="color:var(--mute);font-weight:600">Open a case to spin for up to 25x.</p>`;
    };
    renderIdle();

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      say('Unlocking case…');
      const res = await play({ amount: a });
      if (!res) {
        busy = false;
        return;
      }

      const winner = byId(res.state.prize.id);
      const winIndex = 24;
      const items = [...Array(32)].map((_, i) => (
        i === winIndex ? winner : CASE_PRIZES[(Math.random() * CASE_PRIZES.length) | 0]
      ));

      $('cbox').src = '/assets/cases/case_open.svg';
      const strip = $('cstrip');
      strip.style.transition = 'none';
      strip.style.transform = 'translateX(0px)';
      strip.innerHTML = items.map(p => `<div class="case-item r-${p.rarity}"><img src="${p.img}" alt=""><small>x${p.multiplier}</small></div>`).join('');

      await wait(30);
      const windowWidth = strip.parentElement.clientWidth;
      const cardSpan = 114;
      const offset = winIndex * cardSpan + 52 - windowWidth / 2;

      if (Snd.anim()) {
        strip.style.transition = 'transform 2.1s cubic-bezier(.1,.85,.18,1)';
        strip.style.transform = `translateX(${-offset}px)`;
        for (let i = 0; i < 11; i += 1) {
          Snd.fx('chip', 0.4);
          await wait(175);
        }
        await wait(220);
      } else {
        strip.style.transform = `translateX(${-offset}px)`;
      }

      $('cdesc').textContent = `${winner.name} · ${winner.rarity.toUpperCase()} (x${winner.multiplier})`;
      busy = false;
      settle(res);
    };
  },

  /* ---------- PACKDRAW ---------- */
  packs() {
    const cardImg = r => `/assets/packs/card_${r}.svg`;

    $('stage').innerHTML = `
      <img id="ppack" src="/assets/packs/pack.svg" style="width:110px;height:150px" alt="Pack">
      <div class="pack-row" id="prow">
        ${[0, 1, 2].map(() => `<div class="pack-card"><img src="/assets/packs/card_back.svg" alt="Card"><small style="color:var(--mute)">?</small></div>`).join('')}
      </div>
      <p id="pdesc" style="color:var(--mute);font-weight:600">Rip a pack to reveal 3 rarity cards.</p>`;

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      say('Ripping pack…');
      Snd.fx('shuffle', 0.8);
      const res = await play({ amount: a });
      if (!res) {
        busy = false;
        return;
      }

      $('ppack').src = '/assets/packs/pack_open.svg';
      const pulls = res.state.pulls || [];
      const slots = $('prow').querySelectorAll('.pack-card');
      slots.forEach(s => {
        s.className = 'pack-card';
        s.innerHTML = `<img src="/assets/packs/card_back.svg" alt=""><small style="color:var(--mute)">?</small>`;
      });

      for (let i = 0; i < pulls.length; i += 1) {
        await wait(260);
        const p = pulls[i];
        Snd.fx('flip', 0.85);
        slots[i].className = `pack-card pop r-${p.rarity}`;
        slots[i].innerHTML = `<img src="${cardImg(p.rarity)}" alt="${p.rarity}"><b>${p.rarity.toUpperCase()}</b><small>x${p.multiplier}</small>`;
      }

      $('pdesc').textContent = `Average multiplier x${Number(res.multiplier).toFixed(2)}`;
      busy = false;
      settle(res);
    };
  },

  /* ---------- CROSSY ROAD / HOPPER ---------- */
  hopper() {
    let live = false;
    const cars = [
      '/assets/Crossy_Road/car_red.svg',
      '/assets/Crossy_Road/car_blue.svg',
      '/assets/Crossy_Road/car_yellow.svg',
      '/assets/Crossy_Road/truck.svg',
    ];

    const paint = (state) => {
      const step = state ? state.step : 0;
      const hit = Boolean(state && state.hit);
      const mult = Number((state && state.multiplier) || 1).toFixed(2);
      const rows = [];

      for (let lane = HOPPER_LADDER.length; lane >= 1; lane -= 1) {
        const here = step === lane;
        const cleared = step > lane;
        const car = cars[lane % cars.length];
        const heroImg = hit && step + 1 === lane ? '/assets/Crossy_Road/chicken_hit.svg' : '/assets/Crossy_Road/chicken.svg';
        rows.push(`
          <div class="road-lane ${cleared ? 'cleared' : ''} ${here ? 'active-lane' : ''}">
            <span style="font-weight:700;color:var(--mute);z-index:2">Lane ${lane}</span>
            ${here ? `<img class="road-hero" src="${heroImg}" alt="Hero">` : (hit && step + 1 === lane ? `<img class="road-hero" src="/assets/Crossy_Road/chicken_hit.svg" alt="Hit">` : '')}
            ${!cleared && Snd.anim() ? `<img class="road-car" src="${car}" style="animation-duration:${(2.1 + (lane % 4) * 0.55).toFixed(2)}s;animation-delay:-${(lane * 0.4).toFixed(1)}s" alt="">` : ''}
            <span style="font-weight:800;z-index:2;color:${cleared || here ? 'var(--g1)' : 'var(--text)'}">x${HOPPER_LADDER[lane - 1].toFixed(2)}</span>
          </div>`);
      }

      rows.push(`
        <div class="road-lane safe-start">
          <span style="font-weight:700;color:#86efac">Sidewalk</span>
          ${step === 0 && !hit ? `<img class="road-hero" src="/assets/Crossy_Road/chicken.svg" alt="Ready">` : ''}
          <img src="/assets/Crossy_Road/golden_egg.svg" style="width:26px;height:26px" alt="">
        </div>`);

      $('stage').innerHTML = `
        <div class="big-n" style="font-size:2.4rem">x${mult}</div>
        <div class="road-board ${hit ? 'shake' : ''}">${rows.join('')}</div>`;
    };

    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a });
      busy = false;
      if (!res) return;
      live = true;
      paint(res.state);
      $('go').hidden = true;
      $('cash').hidden = false;
      $('opts').innerHTML = `<button type="button" class="btn big" id="hop">Hop Forward</button>`;
      $('hop').onclick = async () => {
        if (!live || busy) return;
        busy = true;
        const step = await act({ action: 'hop' });
        busy = false;
        if (!step) return;
        paint(step.state);
        if (step.status === 'completed') {
          live = false;
          $('go').hidden = false;
          $('cash').hidden = true;
          $('opts').innerHTML = '';
          if (step.state.hit) Snd.fx('boom', 0.9);
          settle(step, { silentLose: Boolean(step.state.hit) });
        } else {
          Snd.fx('flip', 0.7);
          Snd.play(480 + step.state.step * 45, 0.07);
          say(`Safe on lane ${step.state.step}! Cash out x${Number(step.state.multiplier).toFixed(2)} or hop again.`);
        }
      };
      say('Hop across lanes — cash out before getting hit!');
    };

    $('cash').onclick = async () => {
      if (!live || busy) return;
      busy = true;
      const res = await act({ action: 'cashout' });
      busy = false;
      if (!res) return;
      live = false;
      paint(res.state);
      $('go').hidden = false;
      $('cash').hidden = true;
      $('opts').innerHTML = '';
      settle(res);
    };

    paint(null);
  },
};

(async function main() {
  await Auth.refresh();
  requireAuth();
  if (!Auth.user()) return;
  shell('');

  const requestedId = new URLSearchParams(location.search).get('g');
  const G = window.G = GAMES.find(g => g.id === requestedId) || {
    id: requestedId || GAMES[0].id,
    name: requestedId || GAMES[0].name,
    icon: '🎰',
  };
  document.title = 'Bet777 | ' + G.name;
  $('gt').textContent = G.name;
  remember(G.id);

  $('cash').hidden = true;
  $('half').onclick = () => {
    $('amt').value = Math.max(1, +$('amt').value / 2).toFixed(2);
  };
  $('dbl').onclick = () => {
    const bal = Auth.user() ? Auth.user().balance : 1;
    $('amt').value = Math.max(1, Math.min(bal, +$('amt').value * 2)).toFixed(2);
  };
  $('amt').min = '1';
  $('amt').value = '1';

  $('loader').hidden = true;
  $('wrap').hidden = false;

  const slotIds = ['gates-of-olympus', 'sugar-rush', 'sweet-bonanza', 'fruit-party', 'lucky-777', 'fruit-frenzy', 'candy-cluster', 'dessert-drop', 'thunder-summit'];
  if (G.id === 'dice') games.dice();
  else if (G.id === 'mines') games.mines();
  else if (G.id === 'crash') games.crash();
  else if (G.id === 'blackjack') games.blackjack();
  else if (G.id === 'plinko') games.plinko();
  else if (G.id === 'roulette') games.roulette();
  else if (G.id === 'crossy-road' || G.id === 'road-hopper') games.hopper();
  else if (G.id === 'case-opening') games.cases();
  else if (G.id === 'packdraw') games.packs();
  else if (slotIds.includes(G.id)) games.slots();
  else {
    $('stage').innerHTML = `<div style="font-size:6rem">${G.icon}</div><h2>${G.name} is coming soon</h2>`;
    $('go').disabled = true;
  }
})();
