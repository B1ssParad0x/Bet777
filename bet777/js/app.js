/*
  Bet777 shared frontend: data layer (localStorage stand-in for the Express API), shell, search, settings, sound.
  When the backend is ready, replace Auth/Wallet/Bets internals with Axios/fetch calls from the proposal
  (/api/auth/*, /api/wallet, /api/bets) and keep the function names.
*/

/* ---------- Storage and formatting helpers ---------- */

const DB = {
  get(k, d) {
    try {
      const v = JSON.parse(localStorage.getItem('b7_' + k));
      return v ?? d
    } catch {
      return d
    }
  },
  set(k, v) {
    localStorage.setItem('b7_' + k, JSON.stringify(v))
  }
};

const fmt = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });


/* ---------- Game catalog ---------- */

const GAMES = [
  ['blackjack', 'Blackjack', '🃏', 'originals', ['#ff5ad1', '#7b1fa2']],
  ['mines', 'Mines', '💣', 'originals', ['#ff7a18', '#b3121b']],
  ['plinko', 'Plinko', '🟡', 'originals', ['#ff5ad1', '#5b21b6']],
  ['crash', 'Crash', '🚀', 'originals', ['#8b5cf6', '#2e1065']],
  ['crossy-road', 'Crossy Road', '🐔', 'exclusive', ['#4ade80', '#166534']],
  ['dice', 'Dice', '🎲', 'originals', ['#34d399', '#064e3b']],
  ['roulette', 'Roulette', '🎡', 'originals', ['#fbbf24', '#92400e']],
  ['angry-birds', 'Angry Birds', '🐦', 'exclusive', ['#f87171', '#7f1d1d']],
  ['case-opening', 'Case Opening', '📦', 'exclusive', ['#38bdf8', '#1e3a8a']],
  ['packdraw', 'Packdraw', '🎴', 'exclusive', ['#c084fc', '#581c87']],
  ['gates-of-olympus', 'Gates of Olympus', '⚡', 'slots', ['#facc15', '#1e3a8a']],
  ['sugar-rush', 'Sugar Rush', '🍭', 'slots', ['#f472b6', '#9d174d']],
  ['sweet-bonanza', 'Sweet Bonanza', '🍬', 'slots', ['#fb923c', '#be185d']],
  ['fruit-party', 'Fruit Party', '🍉', 'slots', ['#a3e635', '#15803d']]
].map(a => ({ id: a[0], name: a[1], icon: a[2], cat: a[3], col: a[4] }));

const playing = id => 60 + [...id].reduce((a, c) => a + c.charCodeAt(0), 0) * 7 % 420;


/* ---------- Auth (accounts and session) ---------- */

const Auth = {
  users: () => DB.get('users', {}),

  user() {
    const n = DB.get('session', null);
    return n ? this.users()[n] || null : null
  },

  save(u) {
    const all = this.users();
    all[u.username] = u;
    DB.set('users', all)
  },

  register(username, password) {
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) return 'Username must be 3-16 letters, numbers or underscores.';
    if (password.length < 6) return 'Password must be at least 6 characters.';
    if (this.users()[username]) return 'That username is already taken.';
    this.save({ username, password, balance: 1000, avatar: '🦁', createdAt: Date.now(), lastClaimAt: 0 }); // demo only: backend must store a bcrypt hash
    DB.set('session', username);
    return null
  },

  login(username, password) {
    const u = this.users()[username];
    if (!u || u.password !== password) return 'Incorrect username or password.';
    DB.set('session', username);
    return null
  },

  logout() {
    DB.set('session', null);
    location.href = 'index.html'
  }
};

function requireAuth() {
  if (!Auth.user()) location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search)
}


/* ---------- Wallet (balance, deposits, withdrawals, daily claim) ---------- */

const Wallet = {
  add(delta, desc, type) {
    const u = Auth.user();
    if (!u || u.balance + delta < 0) return false;
    u.balance = +(u.balance + delta).toFixed(2);
    Auth.save(u);
    if (type) DB.set('tx_' + u.username, [{ type, amount: delta, desc, at: Date.now() }, ...DB.get('tx_' + u.username, [])].slice(0, 200));
    const b = document.getElementById('bal');
    if (b) b.textContent = fmt(u.balance);
    return true
  },

  claim() {
    const u = Auth.user(), left = 864e5 - (Date.now() - u.lastClaimAt);
    if (left > 0) return `Next claim in ${Math.ceil(left / 36e5)}h`;
    u.lastClaimAt = Date.now();
    Auth.save(u);
    this.add(500, 'Daily free coins', 'deposit');
    return null
  }
};


/* ---------- Bets (play history) ---------- */

const Bets = {
  record(b) {
    const u = Auth.user();
    DB.set('bets_' + u.username, [{ ...b, won: b.payout > b.amount, at: Date.now() }, ...DB.get('bets_' + u.username, [])].slice(0, 200))
  },
  list: () => DB.get('bets_' + Auth.user().username, [])
};


/* ---------- Sound (Web Audio, no asset files needed; swap in real samples later) ---------- */

const Snd = {
  ctx: null,

  play(f = 440, d = .09, type = 'sine') {
    const s = DB.get('settings', { vol: .5, sound: true });
    if (!s.sound) return;
    try {
      this.ctx = this.ctx || new AudioContext();
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.value = .15 * s.vol;
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(.0001, this.ctx.currentTime + d);
      o.stop(this.ctx.currentTime + d)
    } catch { }
  },

  win() {
    [523, 659, 784].forEach((f, i) => setTimeout(() => this.play(f, .15), i * 90))
  },

  lose() {
    this.play(180, .3, 'sawtooth')
  }
};


/* ---------- Page shell: logo, navigation, top bar ---------- */

const LOGO = `<svg viewBox="0 0 40 40"><path d="M20 3 35 11v18L20 37 5 29V11z" fill="#8b5cf6"/><text x="20" y="26" font-size="16" font-weight="900" text-anchor="middle" fill="#fff" font-family="Outfit">7</text></svg>BET777`;

const NAV = [
  ['🏠', 'Home', 'index.html', 'home'],
  ['🔍', 'Search', '#search'],
  ['♥', 'Favorites', 'index.html#favorites', 'favorites'],
  null,
  ['↻', 'Recently Played', 'index.html#recent', 'recent'],
  ['♛', 'Originals', 'index.html#originals', 'originals'],
  ['7', 'Slots', 'index.html#slots', 'slots'],
  ['★', 'Exclusive', 'index.html#exclusive', 'exclusive'],
  null,
  ['🎁', 'Rewards', 'account.html#rewards', 'rewards']
];

function shell(active) {
  const u = Auth.user();

  document.getElementById('topbar').innerHTML = `<button class="icon" id="burger" aria-label="Menu">☰</button><span class="pill"><b>Casino</b></span><a class="logo" href="index.html">${LOGO}</a><div class="sp"></div>` +
    (u ? `<div class="bal">$<span id="bal">${fmt(u.balance)}</span></div><a class="av" href="account.html" title="Account">${u.avatar}</a>` : `<a class="btn ghost" href="login.html">Sign in</a><a class="btn" href="register.html">Sign up</a>`) +
    `<button class="icon" id="gear" aria-label="Settings">⚙</button>`;

  document.getElementById('sidebar').innerHTML = NAV.map(n => n ? `<a href="${n[2]}" class="${n[3] === active ? 'on' : ''}" ${n[2] === '#search' ? 'data-search' : ''}><span>${n[0]}</span>${n[1]}</a>` : '<hr>').join('');

  document.getElementById('burger').onclick = () => document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('gear').onclick = () => openModal('settings');
  document.querySelector('[data-search]').onclick = e => {
    e.preventDefault();
    openSearch()
  };

  buildModals();
}


/* ---------- Game cards and favorites ---------- */

function gameCard(g) {
  const fav = DB.get('favs', []).includes(g.id);
  return `<a class="card" href="game.html?g=${g.id}"><div class="art" style="background:${g.col[1]}"><span>${g.icon}</span><b>${g.name}</b></div><div class="pl"><i></i>${playing(g.id)} Playing</div><button class="fav ${fav ? 'on' : ''}" data-fav="${g.id}" aria-label="Favorite">♥</button></a>`
}

document.addEventListener('click', e => {
  const f = e.target.closest('[data-fav]');
  if (!f) return;
  e.preventDefault();
  e.stopPropagation();
  let a = DB.get('favs', []);
  a = a.includes(f.dataset.fav) ? a.filter(x => x !== f.dataset.fav) : [...a, f.dataset.fav];
  DB.set('favs', a);
  f.classList.toggle('on');
  Snd.play(660, .06)
});


/* ---------- Modals: settings and search ---------- */

function openModal(id) {
  document.getElementById('m-' + id).classList.add('open')
}

function buildModals() {
  const s = DB.get('settings', { vol: .5, sound: true, anim: true });

  document.body.insertAdjacentHTML('beforeend', `
  <div class="modal" id="m-settings"><div class="mbox sm"><div class="mhead">Settings<button class="icon" data-close>✕</button></div>
   <div class="tog">Sound effects<input type="checkbox" id="s-sound" ${s.sound ? 'checked' : ''}></div>
   <div class="tog" style="display:block">Volume<input type="range" id="s-vol" min="0" max="1" step=".05" value="${s.vol}"></div>
   <div class="tog">Animations<input type="checkbox" id="s-anim" ${s.anim !== false ? 'checked' : ''}></div>
   ${Auth.user() ? '<button class="btn dark big" id="s-out" style="margin-top:20px">Sign out</button>' : ''}</div></div>
  <div class="modal" id="m-search"><div class="mbox"><div class="mhead">Search<button class="icon" data-close>✕</button></div>
   <div class="mtools"><input type="text" id="q" placeholder="Search ${GAMES.length} games"><button class="btn dark" id="rand">Pick Random</button></div>
   <div class="tabs" id="stabs">${['all', 'favorites', 'slots', 'originals', 'exclusive'].map((t, i) => `<button data-t="${t}" class="${i ? '' : 'on'}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div><div class="grid" id="sres"></div></div></div>`);

  // Close buttons and click-outside-to-close
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('open'));
  document.querySelectorAll('.modal').forEach(m => m.onclick = e => {
    if (e.target === m) m.classList.remove('open')
  });

  // Settings
  const save = () => {
    DB.set('settings', { sound: s_sound.checked, vol: +s_vol.value, anim: s_anim.checked });
    Snd.play(520, .06)
  };
  ['s-sound', 's-vol', 's-anim'].forEach(i => document.getElementById(i).onchange = save);
  const so = document.getElementById('s-out');
  if (so) so.onclick = () => Auth.logout();

  // Search
  let tab = 'all';
  const draw = () => {
    const q = document.getElementById('q').value.toLowerCase(), fv = DB.get('favs', []);
    const r = GAMES.filter(g => g.name.toLowerCase().includes(q) && (tab === 'all' || (tab === 'favorites' ? fv.includes(g.id) : g.cat === tab)));
    document.getElementById('sres').innerHTML = r.map(gameCard).join('') || '<p class="empty">No games match your search.</p>'
  };
  document.getElementById('q').oninput = draw;
  document.getElementById('stabs').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    tab = b.dataset.t;
    document.querySelectorAll('#stabs button').forEach(x => x.classList.toggle('on', x === b));
    draw()
  };
  document.getElementById('rand').onclick = () => location.href = 'game.html?g=' + GAMES[Math.random() * GAMES.length | 0].id;
  window.openSearch = () => {
    openModal('search');
    draw();
    document.getElementById('q').focus()
  };
}
