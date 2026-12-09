/*
  Bet777 shared frontend.
  Accounts, wallet, and bets go through the Express API (MongoDB).
  Favorites, recently played, and sound settings stay in localStorage.
*/

for (const key of Object.keys(localStorage)) {
  if (key === 'b7_users' || key === 'b7_session' || key.startsWith('b7_bets_') || key.startsWith('b7_tx_')) {
    localStorage.removeItem(key);
  }
}

const DB = {
  get(k, d) {
    try {
      const v = JSON.parse(localStorage.getItem('b7_' + k));
      return v ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    localStorage.setItem('b7_' + k, JSON.stringify(v));
  },
};

const fmt = n => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
  ['fruit-party', 'Fruit Party', '🍉', 'slots', ['#a3e635', '#15803d']],
].map(a => ({ id: a[0], name: a[1], icon: a[2], cat: a[3], col: a[4] }));

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = DB.get('token', null);
  if (token) headers.Authorization = 'Bearer ' + token;

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body == null ? undefined : JSON.stringify(body),
    });
  } catch {
    return { error: 'Cannot reach the server. Start it with npm run dev in server/.' };
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
    localStorage.removeItem('b7_token');
    localStorage.removeItem('b7_me');
    const page = location.pathname.split('/').pop();
    if (page !== 'login.html' && page !== 'register.html') {
      location.href = 'login.html?next=' + encodeURIComponent(page + location.search);
    }
  }
  if (!res.ok) return { error: data.error || 'Request failed', status: res.status, ...data };
  return data;
}

function showBalance(n) {
  const u = Auth.user();
  if (u && n != null) {
    u.balance = n;
    DB.set('me', u);
  }
  const b = document.getElementById('bal');
  if (b && Auth.user()) b.textContent = fmt(Auth.user().balance);
}

const Auth = {
  user() {
    return DB.get('me', null);
  },

  clear() {
    localStorage.removeItem('b7_token');
    localStorage.removeItem('b7_me');
  },

  async refresh() {
    if (!DB.get('token', null)) {
      this.clear();
      return null;
    }
    const data = await api('/api/auth/me');
    if (data.error || !data.user) {
      this.clear();
      return null;
    }
    DB.set('me', data.user);
    showBalance(data.user.balance);
    return data.user;
  },

  async register(username, password) {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: { username, password },
    });
    if (data.error) return data.error;
    DB.set('token', data.token);
    DB.set('me', data.user);
    return null;
  },

  async login(username, password) {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    if (data.error) return data.error;
    DB.set('token', data.token);
    DB.set('me', data.user);
    return null;
  },

  async logout() {
    await api('/api/auth/logout', { method: 'POST' });
    this.clear();
    location.href = 'index.html';
  },

  async saveProfile(patch) {
    const data = await api('/api/users/me', { method: 'PUT', body: patch });
    if (data.user) DB.set('me', data.user);
    return data;
  },
};

function requireAuth() {
  if (!DB.get('token', null) || !Auth.user()) {
    location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search);
  }
}

const Wallet = {
  async deposit(amount) {
    const data = await api('/api/wallet/deposit', { method: 'POST', body: { amount } });
    if (!data.error) showBalance(data.balance);
    return data;
  },

  async withdraw(amount) {
    const data = await api('/api/wallet/withdraw', { method: 'POST', body: { amount } });
    if (!data.error) showBalance(data.balance);
    return data;
  },

  async claim() {
    const data = await api('/api/wallet/claim', { method: 'POST' });
    if (!data.error) showBalance(data.balance);
    return data;
  },

  async transactions() {
    const data = await api('/api/wallet/transactions?limit=100');
    if (data.error) return [];
    return (data.transactions || []).map(t => ({
      type: t.type,
      desc: t.note || t.type,
      amount: t.amount,
      balanceAfter: t.balanceAfter,
      at: new Date(t.createdAt).getTime(),
    }));
  },
};

const Bets = {
  async list() {
    const data = await api('/api/bets?limit=100');
    if (data.error) return [];
    return (data.bets || []).map(b => ({
      game: b.game,
      gameId: b.gameId,
      amount: b.amount,
      multiplier: b.multiplier || 0,
      payout: b.payout || 0,
      won: Boolean(b.won),
      at: new Date(b.createdAt).getTime(),
    }));
  },
};

const Snd = {
  ctx: null,

  play(f = 440, d = 0.09, type = 'sine') {
    const s = DB.get('settings', { vol: 0.5, sound: true });
    if (!s.sound) return;
    try {
      this.ctx = this.ctx || new AudioContext();
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.value = 0.15 * s.vol;
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + d);
      o.stop(this.ctx.currentTime + d);
    } catch { /* autoplay or missing audio device */ }
  },

  win() {
    [523, 659, 784].forEach((f, i) => setTimeout(() => this.play(f, 0.15), i * 90));
  },

  lose() {
    this.play(180, 0.3, 'sawtooth');
  },
};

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
  ['🎁', 'Rewards', 'account.html#rewards', 'rewards'],
];

function shell(active) {
  const u = Auth.user();

  document.getElementById('topbar').innerHTML = `<button class="icon" id="burger" aria-label="Menu">☰</button><span class="pill"><b>Casino</b></span><a class="logo" href="index.html">${LOGO}</a><div class="sp"></div>` +
    (u ? `<div class="bal">$<span id="bal">${fmt(u.balance)}</span></div><a class="av" href="account.html" title="Account">${u.avatar || '🦁'}</a>` : `<a class="btn ghost" href="login.html">Sign in</a><a class="btn" href="register.html">Sign up</a>`) +
    `<button class="icon" id="gear" aria-label="Settings">⚙</button>`;

  document.getElementById('sidebar').innerHTML = NAV.map(n => n ? `<a href="${n[2]}" class="${n[3] === active ? 'on' : ''}" ${n[2] === '#search' ? 'data-search' : ''}><span>${n[0]}</span>${n[1]}</a>` : '<hr>').join('');

  document.getElementById('burger').onclick = () => document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('gear').onclick = () => openModal('settings');
  document.querySelector('[data-search]').onclick = e => {
    e.preventDefault();
    openSearch();
  };

  buildModals();
}

function gameCard(g) {
  const fav = DB.get('favs', []).includes(g.id);
  return `<a class="card" href="game.html?g=${g.id}"><div class="art" style="background:${g.col[1]}"><span>${g.icon}</span><b>${g.name}</b></div><button class="fav ${fav ? 'on' : ''}" data-fav="${g.id}" aria-label="Favorite">♥</button></a>`;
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
  Snd.play(660, 0.06);
});

function openModal(id) {
  document.getElementById('m-' + id).classList.add('open');
}

function buildModals() {
  if (document.getElementById('m-settings')) {
    document.getElementById('m-settings').remove();
    document.getElementById('m-search').remove();
  }

  const s = DB.get('settings', { vol: 0.5, sound: true, anim: true });

  document.body.insertAdjacentHTML('beforeend', `
  <div class="modal" id="m-settings"><div class="mbox sm"><div class="mhead">Settings<button class="icon" data-close>✕</button></div>
   <div class="tog">Sound effects<input type="checkbox" id="s-sound" ${s.sound ? 'checked' : ''}></div>
   <div class="tog" style="display:block">Volume<input type="range" id="s-vol" min="0" max="1" step=".05" value="${s.vol}"></div>
   <div class="tog">Animations<input type="checkbox" id="s-anim" ${s.anim !== false ? 'checked' : ''}></div>
   ${Auth.user() ? '<button class="btn dark big" id="s-out" style="margin-top:20px">Sign out</button>' : ''}</div></div>
  <div class="modal" id="m-search"><div class="mbox"><div class="mhead">Search<button class="icon" data-close>✕</button></div>
   <div class="mtools"><input type="text" id="q" placeholder="Search ${GAMES.length} games"><button class="btn dark" id="rand">Pick Random</button></div>
   <div class="tabs" id="stabs">${['all', 'favorites', 'slots', 'originals', 'exclusive'].map((t, i) => `<button data-t="${t}" class="${i ? '' : 'on'}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div><div class="grid" id="sres"></div></div></div>`);

  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('open'));
  document.querySelectorAll('.modal').forEach(m => m.onclick = e => {
    if (e.target === m) m.classList.remove('open');
  });

  const save = () => {
    DB.set('settings', { sound: document.getElementById('s-sound').checked, vol: +document.getElementById('s-vol').value, anim: document.getElementById('s-anim').checked });
    Snd.play(520, 0.06);
  };
  ['s-sound', 's-vol', 's-anim'].forEach(i => document.getElementById(i).onchange = save);
  const so = document.getElementById('s-out');
  if (so) so.onclick = () => Auth.logout();

  let tab = 'all';
  const draw = () => {
    const q = document.getElementById('q').value.toLowerCase();
    const fv = DB.get('favs', []);
    const r = GAMES.filter(g => g.name.toLowerCase().includes(q) && (tab === 'all' || (tab === 'favorites' ? fv.includes(g.id) : g.cat === tab)));
    document.getElementById('sres').innerHTML = r.map(gameCard).join('') || '<p class="empty">No games match your search.</p>';
  };
  document.getElementById('q').oninput = draw;
  document.getElementById('stabs').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    tab = b.dataset.t;
    document.querySelectorAll('#stabs button').forEach(x => x.classList.toggle('on', x === b));
    draw();
  };
  document.getElementById('rand').onclick = async () => {
    const button = document.getElementById('rand');
    button.disabled = true;
    const data = await api('/api/games/random');
    button.disabled = false;
    if (data.error || !data.game) return;
    location.href = 'game.html?g=' + encodeURIComponent(data.game.gameId);
  };
  window.openSearch = () => {
    openModal('search');
    draw();
    document.getElementById('q').focus();
  };
}
