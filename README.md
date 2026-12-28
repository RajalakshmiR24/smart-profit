# Smart Profit — Trading Analytics Platform

**Smart Profit** is a full-stack institutional derivatives and Open Interest (OI) analytics web application featuring original branding, a high-density dark trading terminal UI, modular FastAPI backend, PostgreSQL schema with Alembic migrations, WebSocket streaming, JWT authentication, and comprehensive automated tests.

> **Data Transparency Notice:** When no authorized market data provider credentials are configured, Smart Profit serves a clearly labeled deterministic sample dataset (`is_mock: true`, `data_source: "SAMPLE_DATASET"`) and displays a persistent amber disclosure banner in the UI. Sample data is never presented as live exchange data.

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, shadcn/ui-style primitives, TradingView Lightweight Charts, Recharts, Lucide Icons
- **Backend:** Python, FastAPI, PostgreSQL (with SQLite fallback for local dev/testing), SQLAlchemy 2.0, Alembic, Pydantic v2, WebSockets, JWT (`PyJWT`) + Argon2id (`pwdlib`)
- **Testing:** Pytest, Vitest, React Testing Library, Playwright

## Modules Implemented

1. **Dashboard** (`/`) — NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY overview, India VIX, composite market sentiment, top futures gainers/losers, global market indicators, intraday OI chart
2. **Futures OI Analysis** (`/futures-oi`) — Index & stock futures, current & next expiry, basis, rollover, 5-day OI sparklines, interactive build-up filtering (Long Build-up, Short Build-up, Short Covering, Long Unwinding), sortable & searchable table
3. **Trending OI** (`/trending-oi`) — Intraday Call vs Put OI shifts, PE − CE difference, writing activity classification, bullish/bearish interpretation
4. **Big OI Movement** (`/big-oi-movement`) — Configurable percentage threshold scanner for CALL/PUT strike spurts with severity badges and 60-minute OI curve
5. **Option Chain** (`/option-chain`) — Strike-wise CALL/PUT chain with LTP, change, volume, OI, OI change, IV, toggleable Bid/Ask, ATM highlighting, ITM shading, OI depth bars, Max Pain & PCR
6. **OI Statistics** (`/oi-statistics`) — Total Call/Put OI, PCR (OI/Volume/OI Change), ATM OI, Max Pain, participation share, support & resistance walls
7. **OI Charts** (`/oi-charts`) — TradingView Lightweight Charts candlestick view with zoom/pan, strike OI comparison, intraday Call/Put trend, Price vs Total/Futures OI
8. **Options Premium Analysis** (`/options-premium`) — Call vs Put premium comparison, combined straddle premium, historical ATM straddle & IV decay
9. **Historical Data** (`/historical-data`) — Date & interval selector across Historical OI, Option Chain, Futures, and Premium datasets
10. **Advanced Analytics** (`/analytics`) — Straddle/Strangle intraday & expiry payoff charts, Participant-wise OI, FII/DII flows, EOD OI Analyzer & Buzz score, Active Strike IV Smile/Skew, Market Breadth
11. **Watchlists** (`/watchlists`), **Settings & Provider Health** (`/settings`), **Auth** (`/login`, `/register`)

## Quick Start (Local Development)

### 1. Optional: Start PostgreSQL via Docker
```bash
docker compose up -d
```

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit .env to set DATABASE_URL (PostgreSQL) or keep SQLite for quick local dev
.venv\Scripts\alembic upgrade head
.venv\Scripts\python -m scripts.seed_db
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```
- Swagger API Docs: `http://localhost:8000/docs`
- Demo trader credentials (after seed): `demo@smartprofit.io` / `SmartProfit@123`

### 3. Frontend Setup
```bash
cd frontend
cp .env.example .env.local
npm run dev
```
- App URL: `http://localhost:3000`

### 4. Authorized Live Market Data Integration
To connect an authorized broker/vendor API instead of the sample dataset, update `backend/.env`:
```env
MARKET_DATA_PROVIDER=external
EXTERNAL_PROVIDER_BASE_URL=https://your-authorized-provider.example.com/api
EXTERNAL_PROVIDER_API_KEY=your_api_key
```

## Verification Commands

Backend:
```bash
cd backend
.venv\Scripts\pytest -v
```

Frontend:
```bash
cd frontend
npm run typecheck
npm run lint
npm test
npm run build
```
