# Roadmap

- Tasks 1–16: foundation → models → auth → RBAC → accounting → members →
  meals → expenses/baki → bills/deposits → dashboard/summary → month close →
  audit → settings/import/export → billing/admin → landing/PWA → security/CI/
  Playwright + live deploy (Atlas+Firebase+Vercel). See PROGRESS_CHANGELOG.md
  for hashes/test counts.
- Hotfix: firebase-admin ESM (jose override) + COOP. Task 17: mobile fintech
  overhaul. Task 18: shell + deposits 10/10. 18.1: overflow guard.
  Task 19: shared Feedback + meals/expenses/bills 10/10.
- Hotfix 19.1: repo docs single source of truth (AGENTS.md + docs/),
  hamburger drawer navigation, solid segmented chips.
- Task 20: mobile header avatar fix (compact month pill) +
  members + summary 10/10 overhaul.
- Task 21 (final UI milestone, this): minimalist borderless navbar +
  globals.css header-rule fix + audit/billing/settings/admin 10/10.
  ALL 19/19 routes Done.
- Task 22: dynamic PlatformConfig plan/billing config (super-admin
  editable, no redeploy) + join claim/invite preview + WhatsApp onboarding.
  Hotfix 22.1: sidebar/drawer scroll glitch fix.
- Task 23: production hardening & lifecycle polish — landing live
  PlatformConfig pricing, Bengali 404/error/global-error, robots/sitemap,
  invite rotation, leave/archive mess (soft, audit kept), settings danger
  zone, anti-spam mess-creation cap (10 managed) + rate limits.
- Task 24: promote `v3-saas` to `main` (production), `legacy-v2`
  preserves prototype. Task 25: production audit hardening — health
  503 degraded, README direct links, docs branch sync, portable
  Playwright config, zero-meal month-close guard, CI E2E.
- Task 26: accounting integrity hardening — carry-forward source
  tracking, reconciliation-mismatch close guard, reopen consistency
  (next-month locked block + stale carry-forward clearing).
- Task 27: collapsible desktop sidebar on md/lg (toggle persisted
  in localStorage messmeal-sidebar, slide-out + inert, adaptive
  content padding and mess-popover offset; mobile drawer unchanged).
  Hotfix 27.1: single sidebar toggle (top header only, duplicate
  aside-header button removed).
- Task 28: member live card + month-end food-cost projection,
  bill payout tracker (isPaid/paidAt, বাসা ভাড়া chip), settlement
  checklist (settledTransferKeys, works after month lock).
- Task 29: mess transparency suite — receipt photos, personal
  breakdown slip, entry dispute flags, bazaar duty roster.
- Task 30: unified mobile-first UI overhaul — locked radii, Primitives/StatStrip, de-cluttered cards, shimmer loading.tsx + route progress, deposits running-total + meals save-bar fixes, Bengali numerals.
- Task 31: final flagship mobile UI/motion polish — micro-inconsistency cleanup, native transitions, above-fold density.
- Task 32: card/button layout reorganization, dark-mode polish,
  human-readable audit log redesign.
- Task 33: micro-detail pixel perfection audit fix (16 issues, 360/390 light+dark).
- Task 34: customizable meal slots per mess + 1-click Ramadan
  preset (backward-compatible, zero migration).
- Task 35: zero-h-scroll mobile meal log, manager-only meal
  control (self-edit/cutoff removed), 0.25 meal step.
- Task 36: site-wide button width, form control & mobile card
  consistency sweep (Rules A–D, settings + all pages).
- Task 37: shopper-submitted itemized bazaar → manager 1-click
  approval + auto-complete bazaar duty (pending excluded from ledger,
  month-close guard, member own-pending edit only).
- Task 38: performance & 60fps mobile smoothness — local read-only
  session verify, warm React Query cache + nav prefetch, persisted
  active mess, receipt lazy-load, solid mobile header.
- Task 39: critical QA bug-fix suite — mess-switch cross-tenant leak,
  admin approved-tab populate 500, stale cache after mutations, audit
  month filter incl. monthId:null events, payment/join/legal polish.
- Backlog: rename product before selling (name taken), custom domain,
  hostel-owner B2B motion, first paying customers, owner login/first-mess
  real-world test, monitoring/backups review, Playwright logged-in flows.
