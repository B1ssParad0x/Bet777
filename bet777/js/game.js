/*
  Generic game page: bet controls + three playable demos (Dice, Mines, Crash).
  Outcomes are generated client-side ONLY for the prototype. Per the proposal, the real versions must call
  POST /api/games/:gameId/start and /sessions/:id/action so the Express server decides every result.
*/

requireAuth();
shell('');


/* ---------- Page setup ---------- */

const G = GAMES.find(g => g.id === new URLSearchParams(location.search).get('g')) || GAMES[0];
document.title = 'Bet777 | ' + G.name;
gt.textContent = G.name;
DB.set('recent', [G.id, ...DB.get('recent', []).filter(x => x !== G.id)].slice(0, 12));


/* ---------- Shared helpers: messages, bet amount, taking and settling bets ---------- */

const $ = id => document.getElementById(id), say = (t, c) => {
  $('msg').textContent = t;
  $('msg').className = 'msg ' + (c || '')
};

const amount = () => {
  const a = +(+$('amt').value).toFixed(2);
  if (!(a >= .1)) {
    say('Minimum bet is $0.10.', 'loss');
    return 0
  }
  return a
};

$('half').onclick = () => {
  $('amt').value = Math.max(.1, +$('amt').value / 2).toFixed(2)
};
$('dbl').onclick = () => {
  $('amt').value = Math.min(Auth.user().balance, +$('amt').value * 2).toFixed(2)
};

function take(a) {
  if (!Wallet.add(-a)) {
    say('Not enough balance. Add play money in your account.', 'loss');
    return false
  }
  return true
}

function finish(a, mult) {
  const p = +(a * mult).toFixed(2);
  if (p > 0) Wallet.add(p);
  Bets.record({ game: G.name, amount: a, multiplier: mult, payout: p });
  if (p > a) {
    Snd.win();
    say(`You won $${fmt(p)} (x${mult.toFixed(2)})`, 'win')
  } else {
    Snd.lose();
    say(`You lost $${fmt(a)}`, 'loss')
  }
}


/* ---------- Game implementations ---------- */

const games = {

  /* Dice: roll over/under a target */
  dice() {
    let over = true, t = 50;

    $('opts').innerHTML = `<label>Roll <select id="dir"><option value="o">over</option><option value="u">under</option></select> <span id="tv">50</span></label><input type="range" id="tg" min="2" max="98" value="50"><p id="info" style="color:var(--mute);margin-top:8px"></p>`;
    $('stage').innerHTML = `<div class="big-n" id="roll">--.--</div><div class="trk" id="trk"></div>`;

    const upd = () => {
      t = +$('tg').value;
      over = $('dir').value === 'o';
      $('tv').textContent = t;
      const ch = over ? 100 - t : t;
      $('info').textContent = `Win chance ${ch}% | Multiplier x${(99 / ch).toFixed(2)}`;
      $('trk').style.setProperty('--t', (over ? t : 100 - t) + '%');
      $('trk').style.transform = over ? '' : 'scaleX(-1)'
    };
    $('tg').oninput = $('dir').onchange = upd;
    upd();

    $('go').onclick = () => {
      const a = amount();
      if (!a || !take(a)) return;
      const r = +(Math.random() * 100).toFixed(2), win = over ? r > t : r < t, ch = over ? 100 - t : t;
      $('roll').textContent = r.toFixed(2);
      $('roll').style.color = win ? 'var(--g1)' : 'var(--red)';
      Snd.play(400 + r * 4, .08);
      finish(a, win ? 99 / ch : 0)
    }
  },

  /* Mines: reveal gems, avoid bombs, cash out any time */
  mines() {
    let st = null;

    $('opts').innerHTML = `<label for="mc">Mines</label><select id="mc">${[1, 3, 5, 10, 15, 24].map(n => `<option ${n === 3 ? 'selected' : ''}>${n}</option>`).join('')}</select>`;

    const draw = () => {
      $('stage').innerHTML = `<div class="big-n" style="font-size:2.4rem" id="mm">x1.00</div><div class="mines">${[...Array(25)].map((_, i) => `<button class="tile" data-i="${i}" ${st && st.live ? '' : 'disabled'}></button>`).join('')}</div>`;
      $('stage').querySelectorAll('.tile').forEach(b => b.onclick = () => pick(+b.dataset.i))
    };

    const mult = () => {
      let m = .99;
      for (let i = 0; i < st.hits.length; i++) m *= (25 - i) / (25 - st.m - i);
      return st.hits.length ? m : 1
    };

    const end = (boom) => {
      st.live = false;
      $('go').hidden = false;
      $('cash').hidden = true;
      $('mc').disabled = false;
      $('stage').querySelectorAll('.tile').forEach((b, i) => {
        b.disabled = true;
        if (st.mines.has(i)) {
          b.textContent = '💣';
          b.classList.add('bomb')
        } else if (st.hits.includes(i)) {
          b.textContent = '💎';
          b.classList.add('gem')
        }
      });
      finish(st.a, boom ? 0 : mult())
    };

    function pick(i) {
      if (!st.live || st.hits.includes(i)) return;
      if (st.mines.has(i)) {
        Snd.lose();
        return end(true)
      }
      st.hits.push(i);
      Snd.play(500 + st.hits.length * 60, .07);
      const b = $('stage').querySelectorAll('.tile')[i];
      b.textContent = '💎';
      b.classList.add('gem');
      b.disabled = true;
      $('mm').textContent = 'x' + mult().toFixed(2);
      if (st.hits.length === 25 - st.m) end(false)
    }

    $('go').onclick = () => {
      const a = amount();
      if (!a || !take(a)) return;
      const m = +$('mc').value, s = new Set();
      while (s.size < m) s.add(Math.random() * 25 | 0);
      st = { a, m, mines: s, hits: [], live: true };
      say('');
      draw();
      $('go').hidden = true;
      $('cash').hidden = false;
      $('mc').disabled = true
    };

    $('cash').onclick = () => {
      if (st.hits.length) end(false);
      else say('Reveal at least one tile first.')
    };

    draw()
  },

  /* Crash: multiplier climbs until it crashes; cash out first */
  crash() {
    let tm = null, m = 1, a = 0, cp = 0, live = false;

    $('stage').innerHTML = `<div style="font-size:6rem">🚀</div><div class="big-n" id="cm">1.00x</div>`;

    const stop = () => {
      clearInterval(tm);
      live = false;
      $('go').hidden = false;
      $('cash').hidden = true
    };

    $('go').onclick = () => {
      a = amount();
      if (!a || !take(a)) return;
      say('');
      cp = Math.max(1, .99 / (1 - Math.random()));
      m = 1;
      live = true;
      $('cm').style.color = '';
      $('go').hidden = true;
      $('cash').hidden = false;
      tm = setInterval(() => {
        m *= 1.012;
        if (m >= cp) {
          m = cp;
          stop();
          $('cm').textContent = m.toFixed(2) + 'x';
          $('cm').style.color = 'var(--red)';
          finish(a, 0);
          return
        }
        $('cm').textContent = m.toFixed(2) + 'x';
        Snd.play(300 + m * 40, .03)
      }, 50)
    };

    $('cash').onclick = () => {
      if (!live) return;
      const c = m;
      stop();
      $('cm').style.color = 'var(--g1)';
      finish(a, c)
    }
  }
};


/* ---------- Load the selected game (shows the loading screen briefly) ---------- */

setTimeout(() => {
  loader.hidden = true;
  wrap.hidden = false;
  if (games[G.id]) games[G.id]();
  else {
    $('stage').innerHTML = `<div style="font-size:6rem">${G.icon}</div><h2>${G.name} is coming soon</h2><p style="color:var(--mute)">Bet controls, audio and settings are already wired up.</p>`;
    $('go').disabled = true
  }
}, 500);
