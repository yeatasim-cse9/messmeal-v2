# Architecture

## Folder map
- `src/app/(public)/` login, join(+[code]), onboarding is under dashboard
  group; privacy, terms, offline. `src/app/page.tsx` landing, `manifest.ts` PWA.
- `src/app/(dashboard)/dashboard/` home, meals, expenses, bills, deposits,
  members, summary, audit, billing, settings; `(dashboard)/admin/payments`.
- `src/app/api/` auth/session+me, health, messes (CRUD/join), messes/[messId]/
  members, meals, expenses(+baki-payments), bills, deposits, summary, audit,
  billing(+request), export, import/legacy-v2, months close/reopen/export/settlement-checks/flags/duties,
  admin/payments(+decision), admin/config, messes/[messId]/invite/rotate,
  messes/[messId]/leave, DELETE messes/[messId] (soft-archive),
  messes/join/preview (public,
rate-limited, privacy-safe claim/invite preview, no PII).
- `src/components/` layout/DashboardShell, providers (AppProviders,
  MessProvider, PwaRegister), ui (Feedback, Skeleton), charts.
- `src/lib/` projection (pure month-end food-cost estimate), auth, firebase-*, db, env, rbac, plans, admin/super-admin,
  rate-limit, errors, money, date, audit(-format), export, validators/*.
- `src/services/` accounting, settlement, month-summary, month-close (pure
  accounting core, zero DB imports in accounting/settlement).
- `src/models/` 11 Mongoose models (below). `tests/` Vitest + `tests/e2e/`.

## Models (14) + key indexes
User (firebaseUid unique), Mess (inviteCode unique, archivedAt soft-archive
— filtered out of list/requireMessAccess/join/preview), MessMembership
(partial unique messId+userId, claimCode sparse unique, {messId,status}),
Month (unique {messId,monthKey}, member snapshot, signed openingBalances,
carryForwardSourceMonthKey, settledTransferKeys checklist),
MealEntry (unique mess/month/member/date, B/L/D 0–5 guest 0–20),
Expense ({messId,monthId,isDeleted,date:-1}, baki fields, receiptImage data-URL ≤240k), BakiPayment
({messId,monthId,expenseId}), Bill ({messId,monthId,isDeleted}, split list, isPaid/paidAt payout tracker, receiptImage),
Deposit ({messId,monthId,memberId,isDeleted}, pending/verified/rejected),
AuditLog (append-only immutable, {messId,createdAt:-1}),
Subscription ({messId,validUntil:-1}, trxId sparse unique),
EntryFlag ({messId,monthId,status,createdAt:-1}, expense|bill dispute),
BazaarDuty ({messId,monthId,date}, scheduled|completed|missed),
PlatformConfig (singleton key "default" unique; super-admin-editable free
member limit, Pro monthly/yearly amount+days, bKash/Nagad numbers, payment
note — merged over code/env defaults by lib/platform-config, zero redeploy).
All money is integer paisa; soft-delete via isDeleted/status, history kept.

## Auth & RBAC
Firebase Google + Email/Password → ID token → POST /api/auth/session →
7-day HttpOnly session cookie (Admin SDK verify; Task 38: read-only GET/HEAD local verify checkRevoked=false, mutations keep revocation check; receipt list payloads omit base64, GET [id]?receipt=1 on demand).
`requireAuth`, `requireMessAccess(messId, roles?)` (manager/co_manager/
member; 403 without existence leak), `requireSuperAdmin` (SUPER_ADMIN_EMAILS).
PublicUser carries `isSuperAdmin`. Proxy guards dashboard/admin/onboarding.

## Accounting invariants
Food cost ∝ meals, other/bills equal split, largest-remainder paisa-exact
allocation, baki created/repaid(shared|personal)/due, cash-in-hand identity,
reconciliation delta must be 0. Month close locks + carry-forward balances.
Free plan: max active members from PlatformConfig (default 5), last 3
months; Pro price/days from PlatformConfig (default ৳99/mo, ৳999/yr) manual
bKash/Nagad TrxID → super-admin approve (extends expiry, no lost days).

## Security
Rate limits (auth/session 20, join 15, join/preview 20, billing/request 10,
import 5, messes/create 10, invite-rotate 10, archive 10 per min); mess
creation capped at 10 active managed messes per user (Atlas M0 guard);
landing `/` reads live PlatformConfig pricing (ISR 60s, defaults fallback);
Bengali not-found/error/global-error + robots.ts/sitemap.ts (public only),
CSP Firebase/Google-compatible + COOP same-origin-allow-popups, formula-safe
CSV, strict legacy-import validation (proto-pollution, bounds, dry-run),
audit log immutable (GET-only API), SW never caches /api/*, secrets only in
Vercel env. Env names: MONGODB_URI, FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL,
FIREBASE_PRIVATE_KEY, NEXT_PUBLIC_FIREBASE_API_KEY/AUTH_DOMAIN/PROJECT_ID,
NEXT_PUBLIC_APP_URL, SUPER_ADMIN_EMAILS, NEXT_PUBLIC_PAYMENT_BKASH_NUMBER,
NEXT_PUBLIC_PAYMENT_NAGAD_NUMBER.

## Infra
Vercel (project messmeal-v2, production branch main), MongoDB Atlas free
Cluster0 / DB messmeal_prod / user messmeal_app, Firebase project
winter-donation-350e1 renamed "messmeal" (quota), Google+Email auth,
authorized domain messmeal-v2.vercel.app. CI: GitHub Actions on main (typecheck/lint/test/build + Playwright E2E).
