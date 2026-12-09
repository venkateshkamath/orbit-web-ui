# 🌐 ORBIT — Connect Offline. Live More.

<p align="center">
  <img src="public/orbit-icon.png" alt="ORBIT Logo" width="80" />
</p>

<p align="center">
  <strong>ORBIT</strong> is a social platform that helps you discover real-world connections, local events, and communities — all designed to get you off your screen and into the moment.
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#deployment">Deployment</a> •
  <a href="#analytics-dashboard">Analytics</a>
</p>

---

## ✨ Features

- **Premium Landing Page** — Dark-themed, glassmorphic design with smooth GSAP animations
- **Light / Dark Mode** — Seamless theme toggle with system preference detection
- **Waitlist System** — Email + city collection powered by Supabase
- **Analytics Dashboard** — Secured admin panel with real-time waitlist analytics
  - Growth charts (Recharts)
  - City distribution pie chart
  - Global SVG heatmap with pulsing markers
  - Recent signups table with search
  - System health monitoring
- **Responsive Design** — Fully optimized for desktop, tablet, and mobile
- **SEO Optimized** — Semantic HTML, proper heading hierarchy, meta tags

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 7, GSAP |
| **Styling** | Vanilla CSS with custom design tokens |
| **Charts** | Recharts |
| **Backend** | Node.js, Express 5 |
| **Database** | Supabase (PostgreSQL) |
| **Auth** | Backend-secured admin login |
| **Hosting** | Vercel |

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- npm

### Installation

```bash
# Clone the repository
git clone https://github.com/venkateshkamath/orbit-landing.git
cd orbit-landing

# Install dependencies
npm install
```

### Development

Run both the Vite dev server and Express backend:

```bash
# Terminal 1 — Backend API
npm run server

# Terminal 2 — Frontend (Vite dev server with API proxy)
npm run dev
```

The frontend runs on `http://localhost:5173` with API requests proxied to `http://localhost:3001`.

### Production Build

```bash
npm run build    # Build the frontend
npm start        # Serve everything from Express
```

## 🌍 Deployment

Live site is on **Vercel** (`joinorbit.org` → `www.joinorbit.org`). `vercel.json` routes `/api/*` to the Express serverless entry (`api/index.js`), `/event/:id` to `api/event-share` (server-rendered OG HTML), serves the SPA for other routes, and leaves `/.well-known/*` as static JSON (with `Content-Type: application/json` for AASA).

Local / alternate Node hosting still works via `npm run build && npm start`.

### Environment Variables

| Key | Description |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_KEY` | Your Supabase anon/public key |
| `ADMIN_USER` | Admin dashboard username |
| `ADMIN_PASS` | Admin dashboard password |
| `ADMIN_SESSION_SECRET` | **Required for admin.** ≥32 random chars used to sign admin session tokens (e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |
| `REPORT_API_URL` | Base URL of `orbit-report-core-api` (e.g. `http://localhost:8010`). Must be reachable from this server |
| `REPORT_API_KEY` | Shared `x-api-key` for the report service. **Server-only** — never prefix with `VITE_` |
| `ORBIT_API_URL` | Orbit backend base for public share OG (default `https://api.joinorbit.org`). Account bans use it too and have no default |
| `ADMIN_API_KEY` | Required for account bans. Same value (≥32 chars) as in the Orbit backend. **Server-only** |
| `SITE_URL` | Canonical site origin for OG URLs (default `https://www.joinorbit.org`) |
| `NODE_ENV` | Set to `production` |

## 🔗 Event share & App Links

WhatsApp / social crawlers need OG tags in the **first** HTML response. `GET /event/:id` is server-rendered (Express) and fetches:

`GET ${ORBIT_API_URL}/api/events/:id/share/`

If the share API 404s or fails, the page falls back to Orbit branding OG + CTAs (**Open in Orbit** / **Google Play** / **App Store** when configured). No custom URL schemes in WhatsApp-facing copy.

Store CTAs (not waitlist):
- `PLAY_STORE_URL` / `VITE_PLAY_STORE_URL` — default `https://play.google.com/store/apps/details?id=org.orbit.app`
- `APP_STORE_URL` or `ORBIT_APP_STORE_URL` / `VITE_APP_STORE_URL` — set once the iOS listing is live (button hidden until set)

App Links files (no `.html` extension):

- `public/.well-known/apple-app-site-association` — `appID` `FHXCP4XJ54.org.orbit.app`, paths `/event/*`
- `public/.well-known/assetlinks.json` — package `org.orbit.app`

**Android SHA-256:** `sha256_cert_fingerprints` is intentionally empty until filled from EAS / Play Console signing cert. Do not invent a fingerprint — App Links will not verify on Android until a real hash is added.

### Curl checks (after deploy)

```bash
# OG HTML in first response (look for og:title / og:image)
curl -sL "https://www.joinorbit.org/event/TEST_ID" | head -n 40

# iOS AASA — must be application/json, no odd redirects on www
curl -sI "https://www.joinorbit.org/.well-known/apple-app-site-association"

# Android Digital Asset Links
curl -sI "https://www.joinorbit.org/.well-known/assetlinks.json"
curl -s "https://www.joinorbit.org/.well-known/assetlinks.json"
```

## 📊 Analytics Dashboard

Access the admin dashboard at `/orbit-admin` (not linked from the main site for security).

**Features:**
- Total waitlist count & growth velocity
- City distribution with donut chart
- Interactive SVG world heatmap
- Searchable signups table with join dates
- Real-time system health metrics

### Reports dashboard (`/orbit-admin/reports`)

Admin view of user / catchup / message reports from the Orbit app: KPIs, trend & breakdown charts,
rule-based insights, combinable filters (status, reason, target, date range, search), sortable +
paginated table, and a detail drawer with snapshot, reporters and screenshots. Filters live in the URL.

- **Security:** `POST /api/admin/login` issues an HMAC-signed 8h token; every `/api/admin/*` data route verifies it.
  The browser never sees `REPORT_API_KEY` — `server/adminRoutes.js` proxies `GET /reports` server-side
  (`server/reportsClient.js`). Login is rate-limited per IP (best-effort / per instance).
- **Known limit:** the report service returns at most the latest 50 reports with no pagination or stats, so
  filtering, sorting, paging and analytics are computed here over those 50 (the UI shows a notice when capped).
  Server-side paging/stats in `orbit-report-core-api` would lift this.
- **Tests:** `npm test` (Node built-in runner, `server/*.test.js`).

## 📁 Project Structure

```
orbit-landing/
├── server.js              # Express API + static file serving
├── vite.config.js         # Vite config with dev proxy
├── package.json
├── index.html
├── public/                # Static assets + App Links
│   ├── .well-known/
│   │   ├── apple-app-site-association
│   │   └── assetlinks.json
│   ├── orbit-icon.png
│   ├── orbit-hero.png
│   └── feature-*.png
├── eventSharePage.js      # OG HTML for /event/:id
├── vercel.json            # Vercel rewrites + AASA headers
└── src/
    ├── main.jsx           # App entry point
    ├── App.jsx            # Router & layout
    ├── styles/
    │   └── index.css      # Design system & global styles
    └── components/
        ├── Navbar.jsx/css
        ├── Hero.jsx/css
        ├── Features.jsx/css
        ├── HowItWorks.jsx/css
        ├── Community.jsx/css
        ├── FAQ.jsx/css
        ├── Waitlist.jsx/css
        ├── WaitlistModal.jsx/css
        ├── Footer.jsx/css
        ├── ThemeToggle.jsx/css
        ├── Login.jsx/css
        └── Dashboard.jsx/css
```

## 🎨 Design System

ORBIT uses a custom design system with CSS variables:

- **Background**: `#0F0F1A` (Midnight) / `#FAFAFA` (Light)
- **Cards**: `#1C1C2E` / `#FFFFFF`
- **Accent Coral**: `#FF6B6B`
- **Accent Lavender**: `#C4B5FD`
- **Accent Teal**: `#5EEAD4`
- **Font**: [Outfit](https://fonts.google.com/specimen/Outfit) (headings) + System (body)
- **Brand Gradient**: Coral → Lavender → Teal

---

<p align="center">
  Built with ❤️ for real-world connections
</p>
