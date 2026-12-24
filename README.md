# Messmeal — Multi-Tenant Bachelor Mess Management SaaS

**Bengali-first meal, bazaar, baki, utility bill, and deposit accounting built with zero-paisa drift.**

[](https://messmeal-v2.vercel.app)
[Next.js](https://www.google.com/search?q=https%3A%2F%2Fnextjs.org)
[TypeScript](https://www.google.com/search?q=https%3A%2F%2Fwww.typescriptlang.org)
[MongoDB](https://www.google.com/search?q=https%3A%2F%2Fwww.mongodb.com%2Fatlas)
[](#testing--verification)
[](#testing--verification)

---

## Overview

Messmeal replaces error-prone notebooks, spreadsheets, and single-device calculators for shared bachelor messes in Bangladesh with a multi-tenant, server-audited SaaS platform. Every financial figure is computed in **integer paisa** inside MongoDB ACID transactions, ensuring that monthly member balances reconcile to the exact paisa (`sum(memberBalances) === cashInHand - bakiDue`).

- **Live Production App:** [https://messmeal-v2.vercel.app](https://messmeal-v2.vercel.app)
- **Legacy v2 Single-File Prototype:** Preserved in `legacy/v2-prototype/` (and `legacy-v2` backup branch)

---

## Key Features

### Accounting & Financial Integrity
- **Zero-Paisa Drift Engine (`src/services/accounting.ts`):** Pure integer-paisa math using Largest Remainder allocation for meal costs, equal or custom-subset utility bill splits, and shared/personal/baki expenses.
- **Shop Baki Ledger:** Track partial or full shop-credit repayments funded from either the Mess Fund or an individual member's pocket, with atomic balance updates.
- **Dual Settlement Modes:** Instant **Mess Fund** settlement and **Min-Cash-Flow P2P** transfer minimization, plus 1-click Bengali WhatsApp/Messenger summary text copy.
- **Atomic Month Close & Carry-Forward:** Lock finalized months (blocking all mutations via `assertMonthOpen`), carry closing balances forward as next month's Opening Balances, and log audited manager reopens with mandatory reasons.

### Daily Operations & Member Onboarding
- **Daily Meal Matrix & Self-Service Cutoff:** Bulk 0.5-step Breakfast/Lunch/Dinner/Guest meal entry for managers, plus member self-service toggles enforced against an `Asia/Dhaka` cutoff hour.
- **Deposit Verification Workflow:** Members submit bKash, Nagad, Rocket, Cash, or Bank deposits with `TrxID`; managers verify or reject from a dedicated approval queue with 1-tap `TrxID` copy.
- **Privacy-Safe Claim & Invite Preview (`/join/[code]`):** Pre-added members see their exact mess name and pre-created profile name before logging in; managers can share personalized links via 1-click WhatsApp invite buttons and rotate leaked mess invite codes anytime.
- **Immutable Audit Log:** Cursor-paginated timeline recording every create, edit, delete, transfer, lock, and reopen event with before/after diffs.

### Monetization, Security & Platform
- **Dynamic Super Admin Config (`/admin/payments`):** Live MongoDB-backed `PlatformConfig` allowing Super Admins to customize Free member limits, Pro Monthly/Yearly pricing & durations, bKash/Nagad payment numbers, and promo notes—synced automatically to `/`, `/dashboard/billing`, and member-cap enforcement with zero redeploys.
- **Multi-Tenant RBAC & Auth:** Firebase Auth (Google + Email/Password) with 7-day `HttpOnly` session cookies (`AuthN`) paired with per-mess MongoDB roles (`manager`, `co_manager`, `member`) enforced on every API route (`AuthZ`).
- **Data Portability & PWA:** Formula-injection-safe UTF-8 BOM CSV exports, `version: 3` JSON backups, strict Zod Legacy v2 JSON importer with dry-run preview, installable PWA with safe offline fallback, Bengali `404`/error boundaries, and SEO (`robots.txt` + `sitemap.xml`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router), React 19, TypeScript 6 (`strict: true`) |
| **Styling & UI** | Tailwind CSS v4, Lucide Icons, `Hind Siliguri` + `Inter`, Dark Mode |
| **State & Validation** | TanStack Query v5, Zod v4 |
| **Database** | MongoDB Atlas (Replica Set, Mongoose 9, ACID transactions, 12 indexed models) |
| **Authentication** | Firebase Auth Client SDK + `firebase-admin` `HttpOnly` session cookies |
| **Testing & CI** | Vitest (173 unit tests), Playwright (42 responsive checks), GitHub Actions |
| **Deployment** | Vercel (Node 22.x) |

---

## Project Structure

```text
├── AGENTS.md                   # AI & contributor operating rules (single source of truth)
├── PROGRESS_CHANGELOG.md       # Complete task history, commit hashes & 19-route status
├── docs/
│   ├── ARCHITECTURE.md         # System design, 12 MongoDB models, RBAC & accounting invariants
│   ├── DESIGN_SYSTEM.md        # UI/UX contract, Bengali glossary & WCAG 2.2 AA rules
│   └── ROADMAP.md              # Completed phases & future v3.1+ backlog
├── legacy/v2-prototype/        # Archived single-file HTML prototype
├── public/                     # PWA icons and service worker (sw.js)
├── src/
│   ├── app/
│   │   ├── (public)/           # /login, /join, /join/[code], /privacy, /terms, /offline
│   │   ├── (dashboard)/        # /dashboard/*, /onboarding, /admin/payments
│   │   ├── api/                # RESTful Route Handlers (auth, messes, months, billing, admin)
│   │   ├── page.tsx            # Dynamic Bengali landing page
│   │   ├── robots.ts           # Dynamic robots.txt
│   │   ├── sitemap.ts          # Dynamic sitemap.xml
│   │   ├── not-found.tsx       # Bengali 404 page
│   │   ├── error.tsx           # Bengali error boundary
│   │   └── global-error.tsx    # Root error fallback
│   ├── components/             # DashboardShell, Feedback (ConfirmDialog/Toast), Skeletons, Charts
│   ├── lib/                    # Auth, RBAC, plans, platform-config, money, date, rate-limit, env
│   ├── models/                 # 12 indexed Mongoose models
│   └── services/               # Pure integer-paisa accounting & monthly summary engine
└── tests/                      # Vitest unit/integration suites + Playwright E2E responsive specs
```

---

## Local Development

### Prerequisites
- **Node.js `22.x`**
- A **MongoDB Atlas** cluster (replica set enabled for ACID transactions)
- A **Firebase** project with Google and Email/Password sign-in enabled

### 1. Clone & Install

```bash
git clone https://github.com/yeatasim-cse9/messmeal-v2.git
cd messmeal-v2
npm install
```

### 2. Configure Environment Variables

Create `.env.local` in the project root:

```env
# MongoDB Atlas
MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/messmeal_prod?retryWrites=true&w=majority"

# Firebase Admin (Server)
FIREBASE_PROJECT_ID="your-firebase-project-id"
FIREBASE_CLIENT_EMAIL="firebase-adminsdk-xxxxx@your-project.iam.gserviceaccount.com"
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Firebase Client (Public)
NEXT_PUBLIC_FIREBASE_API_KEY="your-web-api-key"
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-firebase-project-id"

# App & Billing Defaults
NEXT_PUBLIC_APP_URL="http://localhost:3000"
SUPER_ADMIN_EMAILS="admin@example.com"
NEXT_PUBLIC_PAYMENT_BKASH_NUMBER="01XXXXXXXXX"
NEXT_PUBLIC_PAYMENT_NAGAD_NUMBER="01XXXXXXXXX"
```

> **Note:** Environment validation in `src/lib/env.ts` is lazy at runtime, so `npm run build` and CI checks succeed even without production secrets loaded locally.

### 3. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](https://www.google.com/search?q=http%3A%2F%2Flocalhost%3A3000).

---

## Testing & Verification

Run the full quality gate before opening a PR or deploying:

```bash
npm run typecheck   # TypeScript strict check (tsc --noEmit)
npm run lint        # ESLint
npm test            # Vitest suite (173 unit & integration tests)
npm run build       # Production Next.js build
npm run test:e2e    # Playwright responsive & visual checks (42 checks)
```

---

## Documentation

Before contributing or running automated coding agents, read the repository documentation:

- [AGENTS.md](https://www.google.com/search?q=.%2FAGENTS.md) — Hard technical boundaries, shared primitives, and commit checklists
- [docs/ARCHITECTURE.md](https://www.google.com/search?q=.%2Fdocs%2FARCHITECTURE.md) — Data models, RBAC, accounting invariants, and API inventory
- [docs/DESIGN\_SYSTEM.md](https://www.google.com/search?q=.%2Fdocs%2FDESIGN_SYSTEM.md) — Component contracts, responsive rules, and Bengali copy standards
- [PROGRESS\_CHANGELOG.md](https://www.google.com/search?q=.%2FPROGRESS_CHANGELOG.md) — Full chronological build log and route verification matrix

---

## Author

Built by **Yeatasim Billah** ([@yeatasim-cse9](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fyeatasim-cse9)).
