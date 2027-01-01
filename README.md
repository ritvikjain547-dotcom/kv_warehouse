# KV — Smart Warehouse Layout & Route Optimiser

Full-stack Node.js warehouse management and multi-city logistics web application.

## Features
- **Node.js Backend (`server.js`)** — Zero external npm dependencies (uses Node.js built-in `http`, `crypto`, `fs`, `path`, `fetch`).
- **Secure Username & Password Authentication**
  - Register, Sign in, Logout with per-user random salt **`scrypt` password hashing** (`crypto.timingSafeEqual`).
  - Persistent `HttpOnly; SameSite=Lax` sessions + login rate limiting.
  - Seeded demo account on first boot: **`demo` / `demo1234`** (includes 2 starter warehouses).
- **Post-Login Warehouse Setup & Manager**
  - Automatically prompts new users after login to enter their warehouse details (name, state/UT, city, type, floor dimensions `L×W m`, pallet capacity).
  - One-click **Add state Capital & Top 3** to create 4 real-coordinate hubs instantly.
- **India Logistics City Directory (All 36 States & Union Territories · 144 Cities)**
  - Every Indian State (28) and Union Territory (8) with its **Capital + 3 Major Cities** (exact WGS84 coordinates).
  - Filter by state, search by city/state, toggle **Capitals only (36)**, or add an entire state's corridor in one click.
- **Backend Route Optimisation API (`POST /api/routes/optimize`)**
  - Runs **Nearest-Neighbor + 2-opt** sequencing using live **OSRM highway distance matrices & polyline geometry** (with automatic `Haversine × 1.24` fallback when offline).
  - Computes distance, estimated drive time, fuel cost (`LCV / Medium / Heavy Semi`), savings vs. manual order, and generates a real **Google Maps multi-stop driving URL** (`Open optimised route in Google Maps ↗`).
  - Optional **Google Maps JavaScript API key** support for live Google Maps tiles, traffic ETAs, and Distance Matrix.
- **Interactive Indoor Floor Planner (`#planner`)**
  - Editable warehouse dimensions, shelf bays, SKU search, Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`), turn-minimizing Dijkstra routing (`Float64Array`), multi-stop **Batch Pick List**, one-click **Smart Slotting Advisor**, CSV export, and clean print sheets.
- **Cloud Workspace Sync** — Per-user indoor layouts, network settings, and saved snapshots persisted in `data/store.json`.

## Quick Start

```bash
cd warehouse
npm start
```

Open **http://localhost:3000** in your browser.

- **Demo login:** `demo` / `demo1234` (or click **Create account** to register your own username & password).
- **Custom port:** `PORT=4000 npm start`

## Project Structure

```text
warehouse/
├── server.js              # Node.js HTTP + REST API + static server
├── package.json           # Scripts (npm start / npm run dev)
├── index.html             # Complete frontend (Auth, Onboarding, Hero, Zones, Planner, Multi-Site)
├── lib/
│   ├── db.js              # Atomic JSON store (data/store.json)
│   ├── auth.js            # scrypt hashing, sessions, cookies, rate limiter, demo user seed
│   └── optimizer.js       # OSRM table/route + Haversine fallback + NN + 2-opt + Google Maps URL
├── data/
│   ├── india-cities.js    # 36 States/UTs × 4 cities (144 verified cities)
│   └── store.json         # Auto-generated user/warehouse/session database
└── assets/                # Hero poster, video & 60 WebP animation frames
```

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/health` | Public | Server status & city counts |
| `POST` | `/api/auth/register` | Public | Create user account |
| `POST` | `/api/auth/login` | Public | Verify username & password |
| `POST` | `/api/auth/logout` | Public | Destroy session |
| `GET` | `/api/auth/me` | Public | Check current session |
| `GET` | `/api/cities/states` | Public | All 36 States/UTs grouped with 4 cities each |
| `GET` | `/api/cities?state=&q=&capitalsOnly=` | Public | Search/filter all 144 Indian cities |
| `GET/POST` | `/api/warehouses` | Required | List / create user warehouses |
| `PUT/DELETE` | `/api/warehouses/:id` | Required | Update / delete a user warehouse |
| `POST` | `/api/routes/optimize` | Public | Optimise multi-stop route (OSRM / Haversine + Google Maps URL) |
| `GET/PUT` | `/api/workspace` | Required | Load / save user workspace state |
| `GET/POST/DELETE` | `/api/snapshots` | Required | Manage named layout snapshots |
