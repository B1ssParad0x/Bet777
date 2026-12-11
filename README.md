# Bet777 — Provably Fair Play-Money Online Casino

> **Disclaimer:** Bet777 uses **play money only**. No real-money deposits, payouts, or gambling take place on this platform. Therefore, legal as can be!

## Presentation & Team

- **Live Deployment URL:** Hosted on Sean's Raspberry Pi 5 server over HTTPS via ngrok (see [Hosting & Deployment Solution](#hosting--deployment-solution)).

### Team 7 — Members & Roles

| Member | Role & Contributions |
| --- | --- |
| **Christian Morgan** | **Database** — MongoDB Atlas cluster administration, Mongoose schema design, indexing, seed data, and ledger consistency |
| **Billy W.** | **Frontend** — Responsive UI/UX, lobby & category views, custom SVG game artwork and animations using Figma, and audio work |
| **Sean Gallagher** | **Backend & Deployment** — Node.js/Express REST API, provably fair AES-256 game engines, password hashing & encryption, and Raspberry Pi 5 + ngrok hosting |
| **Tianyi Zhang** | **Architecture, Documentation & Presentation** — System integration, technical specifications, testing, and slide deck |

---

## Overview

**Bet777** is a full-stack web application built on **MongoDB, Express, Node.js, and modern client-side JavaScript/HTML5/CSS3** replicating the architecture of high-concurrency virtual gaming platforms. Every game outcome is computed server-side using a **provably fair AES-256-CTR + SHA-256 cryptographic engine**, balances are updated atomically in MongoDB to prevent double-spending or negative balances, and player credentials are both **salted-hashed with bcrypt and encrypted at rest with AES-256-GCM**.

### Core Features

1. **In-House Casino & Slot Games (13 Lobby Games + Extra Slot Themes)**
   - **Originals:** Blackjack (hit, stand, double down), Mines (custom 1–24 mines & live cashout), Crash (real-time rising multiplier & cashout), Plinko (8/12/16 rows across low/medium/high risk), Dice (over/under slider), and European Roulette.
   - **Exclusives:** Crossy Road (lane-hopping multiplier ladder), Case Opening (weighted rarity reel), and Packdraw (three-card rarity reveal).
   - **Slots:** Gates of Olympus, Sugar Rush, Sweet Bonanza, and Fruit Party (5×3 reel cabinets with center payline and scatter payouts).
   - **Search, Categories & Random Game Picker:** Instant search modal, Favorites, Recently Played, and a server-backed `GET /api/games/random` picker.
2. **Play-Money Wallet & Atomic Transaction Ledger**
   - New accounts receive **$1,000.00** in starting play coins plus a **24-hour Daily Free Coins claim (`+$500.00`)**.
   - Play-money **Deposit** and **Withdraw** flows with full ledger tracking (`balanceAfter`, timestamps, and notes).
   - Every debit uses a single atomic MongoDB `findOneAndUpdate` with `{ balance: { $gte: amount } }` and `$inc`, preventing race conditions and negative balances.
3. **Player Account, Profile Customization & History**
   - Sign-up, sign-in, session persistence, instant profile avatar selection, automatic **Favorite Game** tracking, **Bet History** table, and **Wallet Transactions** ledger.

---

## Encrypted & Hashed Passwords (Sign-Up & Login Security)

Bet777 implements **both cryptographic hashing and authenticated encryption at rest** for user credentials (`server/utils/passwordCrypto.js` and `server/routes/auth.js`), paired with signed JWT authentication:

1. **Sign-Up Validation (`POST /api/auth/register`):**
   - Validates username length (`3–24` characters), enforces uniqueness via both route checks and a MongoDB unique index on `users.username`, verifies minimum password length (`6+` characters), and confirms password match + age/play-money acknowledgement on the registration form.
2. **Salted Adaptive Hashing (`bcryptjs`):**
   - Plaintext passwords are never stored or logged. On registration, the password is first salted and hashed using **bcrypt (10 cost rounds)**, producing an irreversible one-way digest resistant to rainbow tables and brute-force attacks.
3. **Authenticated Encryption at Rest (`AES-256-GCM`):**
   - Before writing to MongoDB, the bcrypt digest is encrypted using **AES-256-GCM** with:
     - A 256-bit key derived via `SHA-256` from the server secret (`PASSWORD_SECRET` / `JWT_SECRET`), kept strictly in environment variables off the database server.
     - A fresh cryptographically random 96-bit initialization vector (`crypto.randomBytes(12)`) per password.
     - A 128-bit GCM authentication tag to detect any tampering with stored ciphertexts.
   - MongoDB stores only the authenticated ciphertext envelope (`enc:v1:<ivHex>:<authTagHex>:<ciphertextHex>`). Even if the database collection were exposed independently of the application server, offline password cracking cannot begin without the server's 256-bit AES key.
4. **Login Verification (`POST /api/auth/login`):**
   - The server decrypts the `enc:v1:...` envelope in memory using AES-256-GCM (verifying the authentication tag first), then runs constant-time `bcrypt.compare(password, digest)`.
   - On success, the server issues a signed **JSON Web Token (`JWT`, 7-day expiry)** verified by `server/middleware/auth.js` (`Authorization: Bearer <token>`), and `User.toSafeJSON()` strips `passwordHash` and private seeds from every API response.

---

## Hosting & Deployment Solution

Bet777 is deployed on dedicated Linux ARM64 hardware (**Raspberry Pi 5** running Debian 12 Bookworm) and exposed publicly over HTTPS using **ngrok**, connected to a cloud **MongoDB Atlas** replica set:

```text
Browser (HTTPS)
   │
   ▼
ngrok Edge Tunnel (TLS termination, public *.ngrok-free.app HTTPS endpoint)
   │
   ▼
Raspberry Pi 5 — Debian 12 (aarch64)
   ├── systemd: bet777-ngrok.service  ──► Forwards public HTTPS traffic to 127.0.0.1:5000
   └── systemd: bet777.service        ──► Node.js 20 + Express (serves /client, /assets, and /api/*)
                                               │
                                               ▼
                                    MongoDB Atlas Cluster (TLS)
                                    Database: bet777 (6 collections)
```



## Provably Fair Cryptography (`AES-256-CTR` + `SHA-256`)

All game outcomes are generated on the Express server (`server/fairness/`) and are independently verifiable by the player:

- Before any bet, the user is shown `serverSeedHash = SHA-256(serverSeed)` alongside their editable `clientSeed` and current `nonce`.
- Each random draw `c = 0, 1, 2, ...` encrypts a 128-bit counter block using **AES-256-CTR** keyed by `SHA-256(serverSeed + ":aes-256-key")` with IV derived from `SHA-256("iv:" + gameId + ":" + clientSeed + ":" + nonce + ":" + c)`, using rejection sampling to eliminate modulo bias.
- Rotating the seed (`POST /api/fairness/rotate`, blocked while any round is active) archives and reveals the prior `serverSeed` in `seedarchives`, allowing `POST /api/fairness/verify` to replay any historical bet from cursor `0` and prove the outcome was predetermined.

---

## Database Models & Full CRUD Operations

Bet777 defines **6 Mongoose models** in `server/models/` backed by MongoDB Atlas (`bet777` database):

- `User` (`users`) — Username, AES-256-GCM + bcrypt `passwordHash`, `balance`, `lastClaimAt`, `avatar`, `favoriteGame`, and provably fair seed state.
- `Game` (`games`) — Seeded game catalog (`gameId`, `name`, `type`, `minBet`, `maxBet`, `enabled`, `thumbnail`).
- `GameSession` (`gamesessions`) — Active and completed multi-step game rounds (`state`, hidden `secret`, `fairness`, `actions`).
- `Bet` (`bets`) — Permanent bet history records linked to `User` and `GameSession`.
- `Transaction` (`transactions`) — Play-money wallet ledger (`claim`, `deposit`, `withdraw`, `bet`, `payout`, `balanceAfter`).
- `SeedArchive` (`seedarchives`) — Revealed server seeds for provably fair verification.

### CRUD Summary & Key API Endpoints

| CRUD | Endpoint | Description |
| --- | --- | --- |
| **Create** | `POST /api/auth/register` | Create a new user account with hashed + AES-256-GCM encrypted password |
| **Create** | `POST /api/games/:gameId/start` | Debit stake atomically, open a `GameSession`, and record `Bet` / `Transaction` |
| **Create** | `POST /api/wallet/deposit` · `/withdraw` · `/claim` | Create play-money wallet transactions and update balance |
| **Read** | `GET /api/games` · `GET /api/games/random` | List enabled lobby catalog or sample a random game |
| **Read** | `GET /api/auth/me` · `GET /api/users/me/stats` | Read authenticated user profile, balance, and aggregated stats |
| **Read** | `GET /api/bets` · `GET /api/wallet/transactions` | Read player bet history and wallet transaction ledger |
| **Update** | `PUT /api/users/me` | Update username, profile avatar, or favorite game |
| **Update** | `POST /api/games/sessions/:sessionId/action` | Advance an active game session (`hit`, `stand`, `double`, `reveal`, `hop`, `cashout`) |
| **Update** | `PUT /api/fairness/client-seed` · `POST /api/fairness/rotate` | Update client seed or rotate & reveal server seed |
| **Delete** | `DELETE /api/users/me` | Delete user account and associated bets, sessions, transactions, and seed archives |
| **Seed / Reset** | `npm run seed` · `npm run db:reset` | Seed/prune the game catalog or reset player collections cleanly |

---

## Project Structure

```text
Bet777/
├── assets/                  # Custom SVG cards, mines, slots, roulette, crash & SoundVFX audio
├── client/                  # Frontend pages, responsive stylesheet, and API/game controllers
│   ├── index.html           # Casino lobby, categories, search modal & favorites
│   ├── game.html            # Unified interactive stage for all casino & slot games
│   ├── account.html         # Profile, avatar picker, favorite game, bets, transactions & wallet
│   ├── login.html           # Sign-in page
│   ├── register.html        # Sign-up page
│   ├── css/style.css        # Responsive layout, theme & keyframe animations
│   └── js/
│       ├── app.js           # API client, Auth/Wallet/Bets state, sound engine & navigation shell
│       └── game.js          # Animated stages for all Originals, Exclusives & Slots
├── server/                  # Node.js + Express + Mongoose backend
│   ├── index.js             # Express entry point, static serving, no-store cache headers & auto-seed
│   ├── config/db.js         # MongoDB Atlas connection
│   ├── middleware/auth.js   # JWT signing & Bearer authentication middleware
│   ├── fairness/            # AES-256-CTR RNG, seed management, odds & replay verification
│   ├── games/               # Server-side engines (Blackjack, Mines, Crash, Plinko, Dice, Roulette, Slots, etc.)
│   ├── models/              # User, Game, GameSession, Bet, Transaction, SeedArchive schemas
│   ├── routes/              # auth, wallet, games, bets, users, fairness routers
│   ├── seed/games.js        # Game catalog seed & pruning script
│   ├── services/            # Session orchestration & bet settlement
│   └── utils/               # Atomic balance ($inc) & bcrypt + AES-256-GCM password crypto
└── Docs/                    # Project proposal & database documentation
```

---

## Running Locally

### Prerequisites

- **Node.js** 18+ and **npm**
- A **MongoDB Atlas** connection string (or local MongoDB instance)

### 1. Configure Environment Variables

Copy `server/.env.example` to `server/.env` and fill in your MongoDB URI and secret:

```bash
cp server/.env.example server/.env
```

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.example.mongodb.net/bet777?retryWrites=true&w=majority
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_ORIGIN=http://localhost:5000
STARTING_BALANCE=1000
DAILY_CLAIM_AMOUNT=500
```

### 2. Install Dependencies, Seed & Start

```bash
cd server
npm install
npm run seed
npm run dev
```

Open **http://localhost:5000** in your browser.

---




              \
               \
                \\
                 \\
                  >\/7
              _.-(6'  \
             (=___._/` \
                  )  \ |
                 /   / |
                /    > /
               j    < _\
           _.-' :      ``.
           \ r=._\        `.
          <`\\_  \         .`-.
           \ r-7  `-. ._  ' .  `\
            \`,      `-.`7  7)   )
             \/         \|  \'  / `-._
                        ||    .'
                         \\  (
                          >\  >
                      ,.-' >.'
                     <.'_.''
                       <'

