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
| `REPORT_READ_KEY` | Read-only report service credential. **Server-only** — never prefix with `VITE_` |
| `REPORT_STATUS_KEY` | Separate status credential, required only when editing is enabled. Never use the worker ingestion key. |
| `REPORT_STATUS_UPDATES_ENABLED` | Server only. Defaults to `false`. Only `true` enables status changes. |
| `ADMIN_MODERATION_ENABLED` | Server only. Defaults to `false`. Only `true` enables Orbit account and content lookups and actions. |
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

The dashboard defaults to **read-only**. Set both flags above to `false` or leave them unset.
Configure `ADMIN_USER`, `ADMIN_PASS`, `ADMIN_SESSION_SECRET`, `REPORT_API_URL` and `REPORT_READ_KEY`
on the server alongside the existing site settings. No Orbit moderation key or MongoDB URI is needed.
Use separate synthetic data and credentials for development and preview. Keep all secrets out of
`VITE_*`, source control and client code. For production, the Reports base URL is
`https://reports.joinorbit.org` and the server key comes from SSM `/orbit-reports/prod/REPORT_READ_KEY`.

- **Access** — Login issues a signed eight-hour token. Login and session verification return
  `capabilities.reportStatusUpdates` and `capabilities.moderation` for the UI. The server checks
  the session and current flags on each protected action. Missing or invalid sessions get 401
  and disabled actions get 403. Reload after a configuration change to refresh the UI.
- **Coverage** — The server requests up to 50 latest reports using `GET /reports`, passing through
  a single status and a single target type when selected. It applies other filters, search, sorting,
  pagination and statistics to that window. The unresolved queue advances oldest first as reports close.
  The detail drawer fetches its own authenticated report. Screenshots require a fresh authorized request.
  Ordinary lists share a 10-second cache only within the same signed session. Manual refresh bypasses cached and pending results. Visible tabs refresh every 60 seconds.
  Sign in again after the upgrade. Legacy sessions lack the new session identifier. Manual email exports require a current admin session and an explicit EXPORT_EMAIL.
  Message reports show metadata, reporter statements and private evidence. Chat bodies and chat attachments are excluded, including in older snapshots.
- **Local checks** — Run `npm ci`, `npm test` and `npm run build`. The route tests use a loopback
  server and synthetic responses. They need no live API keys or database access.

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
