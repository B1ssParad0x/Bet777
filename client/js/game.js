/*
  Game page. Every result comes from the Express server.
  POST /api/games/:gameId/start and /api/games/sessions/:id/action
*/

const $ = id => document.getElementById(id);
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

function cards(list) {
  return (list || []).map(c => `<span class="chip" style="display:inline-block;margin:4px;padding:8px 10px;border-radius:8px;background:#111827">${c.code === 'back' ? '🂠' : `${c.rank}${c.suit}`}</span>`).join('');
}

function settle(res) {
  if (res.balance != null) showBalance(res.balance);
  if (res.status === 'completed') {
    sessionId = null;
    $('go').hidden = false;
    $('cash').hidden = true;
    const won = res.payout > res.bet?.amount || res.won;
    if (res.payout > 0 && res.won) {
      Snd.win();
      say(`You won $${fmt(res.payout)} (x${Number(res.multiplier).toFixed(2)})`, 'win');
    } else if (res.payout > 0) {
      Snd.play(440, 0.12);
      say(`Returned $${fmt(res.payout)} (x${Number(res.multiplier).toFixed(2)})`, '');
    } else {
      Snd.lose();
      say('No win this round.', 'loss');
    }
    return;
  }
  say('');
}

async function play(body) {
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

const games = {
  dice() {
    let over = true;
    let t = 50;
    $('opts').innerHTML = `<label>Roll <select id="dir"><option value="o">over</option><option value="u">under</option></select> <span id="tv">50</span></label><input type="range" id="tg" min="2" max="98" value="50"><p id="info" style="color:var(--mute);margin-top:8px"></p>`;
    $('stage').innerHTML = `<div class="big-n" id="roll">--.--</div>`;
    const upd = () => {
      t = +$('tg').value;
      over = $('dir').value === 'o';
      $('tv').textContent = t;
      const ch = over ? 100 - t : t;
      $('info').textContent = `Win chance ${ch.toFixed(2)}% | Multiplier x${(0.99 / (ch / 100)).toFixed(2)}`;
    };
    $('tg').oninput = $('dir').onchange = upd;
    upd();
    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a, target: t, condition: over ? 'over' : 'under' });
      busy = false;
      if (!res) return;
      $('roll').textContent = Number(res.state.roll).toFixed(2);
      $('roll').style.color = res.won ? 'var(--g1)' : 'var(--red)';
      settle(res);
    };
  },

  mines() {
    let live = false;
    $('opts').innerHTML = `<label for="mc">Mines</label><select id="mc">${[1, 3, 5, 10, 15, 24].map(n => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    const draw = (state) => {
      const revealed = new Set((state && state.revealed) || []);
      const mines = new Set((state && state.minePositions) || []);
      const done = state && state.status === 'completed';
      $('stage').innerHTML = `<div class="big-n" style="font-size:2.4rem" id="mm">x${Number((state && state.multiplier) || 1).toFixed(2)}</div><div class="mines">${[...Array(25)].map((_, i) => {
        let mark = '';
        let cls = 'tile';
        if (mines.has(i)) { mark = '💣'; cls += ' bomb'; }
        else if (revealed.has(i)) { mark = '💎'; cls += ' gem'; }
        const disabled = !live || revealed.has(i) || done ? 'disabled' : '';
        return `<button class="${cls}" data-i="${i}" ${disabled}>${mark}</button>`;
      }).join('')}</div>`;
      $('stage').querySelectorAll('.tile').forEach(b => b.onclick = () => pick(+b.dataset.i));
    };
    async function pick(i) {
      if (!live || busy) return;
      busy = true;
      const res = await act({ action: 'reveal', index: i });
      busy = false;
      if (!res) return;
      live = res.status === 'active';
      draw({ ...res.state, status: res.status });
      if (!live) {
        $('go').hidden = false;
        $('cash').hidden = true;
        $('mc').disabled = false;
        settle(res);
      } else Snd.play(500, 0.07);
    }
    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a, mines: +$('mc').value });
      busy = false;
      if (!res) return;
      live = true;
      say('');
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

  crash() {
    let timer = null;
    let m = 1;
    let live = false;
    $('stage').innerHTML = `<div style="font-size:6rem">🚀</div><div class="big-n" id="cm">1.00x</div>`;
    const stop = () => {
      clearTimeout(timer);
      live = false;
      $('go').hidden = false;
      $('cash').hidden = true;
    };
    async function step() {
      if (!live) return;
      m = +(m * 1.012).toFixed(2);
      const res = await act({ action: 'tick', multiplier: m });
      if (!res || !live) return;
      if (res.status === 'completed') {
        stop();
        $('cm').textContent = (res.state.crashPoint || m).toFixed(2) + 'x';
        $('cm').style.color = 'var(--red)';
        settle(res);
        return;
      }
      $('cm').textContent = m.toFixed(2) + 'x';
      timer = setTimeout(step, 90);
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
      $('cm').style.color = '';
      $('cm').textContent = '1.00x';
      $('go').hidden = true;
      $('cash').hidden = false;
      say('Rising. Cash out before it crashes.');
      timer = setTimeout(step, 90);
    };
    $('cash').onclick = async () => {
      if (!live) return;
      live = false;
      clearTimeout(timer);
      const at = Math.max(1.01, m);
      const res = await act({ action: 'cashout', multiplier: +at.toFixed(2) });
      stop();
      if (!res) return;
      $('cm').textContent = Number(res.multiplier || res.state.crashPoint || at).toFixed(2) + 'x';
      $('cm').style.color = res.won ? 'var(--g1)' : 'var(--red)';
      settle(res);
    };
  },

  blackjack() {
    const paint = (state) => {
      $('stage').innerHTML = `<p>Dealer ${state.dealerTotal == null ? '' : '(' + state.dealerTotal + ')'}</p><div>${cards(state.dealer)}</div><p style="margin-top:16px">You (${state.playerTotal})</p><div>${cards(state.player)}</div>` +
        (state.outcome ? `<p style="margin-top:16px">${state.outcome}</p>` : '');
    };
    const controls = (active) => {
      $('opts').innerHTML = active ? `<div style="display:flex;gap:8px;margin-top:8px"><button class="btn dark" id="hit">Hit</button><button class="btn dark" id="stand">Stand</button><button class="btn dark" id="double">Double</button></div>` : '';
      if (!active) return;
      $('hit').onclick = () => move('hit');
      $('stand').onclick = () => move('stand');
      $('double').onclick = () => move('double');
    };
    async function move(action) {
      if (busy) return;
      busy = true;
      const res = await act({ action });
      busy = false;
      if (!res) return;
      paint(res.state);
      controls(res.status === 'active');
      $('go').hidden = res.status === 'active';
      if (res.status === 'completed') settle(res);
    }
    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a });
      busy = false;
      if (!res) return;
      paint(res.state);
      const active = res.status === 'active';
      $('go').hidden = active;
      controls(active);
      if (!active) settle(res);
      else say('Hit, stand, or double.');
    };
    $('stage').innerHTML = '<p style="color:var(--mute)">Place a bet to deal.</p>';
  },

  plinko() {
    $('opts').innerHTML = `<label>Rows <select id="rows"><option>8</option><option selected>12</option><option>16</option></select></label> <label>Risk <select id="risk"><option>low</option><option selected>medium</option><option>high</option></select></label>`;
    $('stage').innerHTML = `<div class="big-n" id="slot">-</div><p id="path" style="color:var(--mute)"></p>`;
    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a, rows: +$('rows').value, risk: $('risk').value });
      busy = false;
      if (!res) return;
      $('slot').textContent = 'x' + Number(res.multiplier).toFixed(2);
      $('path').textContent = (res.state.path || []).join(' ');
      settle(res);
    };
  },

  roulette() {
    $('opts').innerHTML = `<label>Bet <select id="bt"><option value="color">color</option><option value="parity">even/odd</option><option value="number">number</option></select></label> <input id="bv" value="red" style="margin-top:8px">`;
    $('stage').innerHTML = `<div class="big-n" id="pocket">-</div>`;
    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const betType = $('bt').value;
      let value = $('bv').value.trim();
      if (betType === 'number') value = Number(value);
      const res = await play({ amount: a, betType, value });
      busy = false;
      if (!res) return;
      $('pocket').textContent = res.state.result + ' ' + res.state.color;
      settle(res);
    };
  },

  slots() {
    $('stage').innerHTML = `<div id="grid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;max-width:420px;margin:0 auto"></div>`;
    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a });
      busy = false;
      if (!res) return;
      const grid = res.state.grid || [];
      $('grid').innerHTML = grid.flat().map(sym => `<div class="tile" style="height:64px">${sym}</div>`).join('');
      settle(res);
    };
  },

  instant(label) {
    $('stage').innerHTML = `<div class="big-n" id="prize">${G.icon}</div><p id="detail" style="color:var(--mute)">${label}</p>`;
    $('go').onclick = async () => {
      const a = amount();
      if (!a || busy) return;
      busy = true;
      const res = await play({ amount: a });
      busy = false;
      if (!res) return;
      const prize = res.state.prize || res.state.pulls;
      $('prize').textContent = 'x' + Number(res.multiplier).toFixed(2);
      $('detail').textContent = JSON.stringify(prize);
      settle(res);
    };
  },

  hopper() {
    let live = false;
    const paint = (state) => {
      $('stage').innerHTML = `<div style="font-size:5rem">${state && state.hit ? '💥' : G.icon}</div><div class="big-n">x${Number((state && state.multiplier) || 1).toFixed(2)}</div><p style="color:var(--mute)">Lane ${state ? state.step : 0}${state && state.nextMultiplier ? ' · next x' + state.nextMultiplier : ''}</p>`;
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
      $('opts').innerHTML = `<button class="btn dark big" id="hop">Hop</button>`;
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
          settle(step);
        } else Snd.play(480, 0.06);
      };
      say('Hop, or cash out.');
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

  const slots = ['gates-of-olympus', 'sugar-rush', 'sweet-bonanza', 'fruit-party', 'lucky-777', 'fruit-frenzy', 'candy-cluster', 'dessert-drop', 'thunder-summit'];
  if (G.id === 'dice') games.dice();
  else if (G.id === 'mines') games.mines();
  else if (G.id === 'crash') games.crash();
  else if (G.id === 'blackjack') games.blackjack();
  else if (G.id === 'plinko') games.plinko();
  else if (G.id === 'roulette') games.roulette();
  else if (G.id === 'crossy-road' || G.id === 'angry-birds' || G.id === 'road-hopper') games.hopper();
  else if (G.id === 'case-opening') games.instant('Open a case.');
  else if (G.id === 'packdraw') games.instant('Draw a pack.');
  else if (slots.includes(G.id)) games.slots();
  else {
    $('stage').innerHTML = `<div style="font-size:6rem">${G.icon}</div><h2>${G.name} is coming soon</h2>`;
    $('go').disabled = true;
  }
})();
