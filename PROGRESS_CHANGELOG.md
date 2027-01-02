# Messmeal v3 — Progress Changelog

> **Rule for every future task:** read this file before starting, and update it
> (task row, page status, test counts) in the same commit as the task.
> Branch: `main` is the production SaaS branch (promoted from `v3-saas` in
> Task 24, 2026-12-24). `legacy-v2` preserves the original v2 prototype.
> Live: https://messmeal-v2.vercel.app
> Docs: `AGENTS.md` (read first) · `docs/ARCHITECTURE.md` · `docs/DESIGN_SYSTEM.md` · `docs/ROADMAP.md`

## Completed tasks

| Task | Scope | Pushed commit | Tests |
| --- | --- | --- | --- |
| 1–2 | Next.js foundation, design tokens, MongoDB models | `f67eb94` | — |
| 3 | Firebase Auth (client + admin session) | `67a6e64` | — |
| 4 | RBAC, mess CRUD, invite/claim, dashboard shell | `8283f21` | — |
| 5 | Accounting engine (paisa-exact ledger + settlement) | `f67f007` | — |
| 6 | Members management | `6868ead` | — |
| 7 | Meals (matrix, self-service cutoff, log) | `ae050f5` | — |
| 8 | Expenses + baki ledger | `09c99e5` | — |
| 9 | Bills + deposits | `93113e9` | — |
| 10 | Dashboard + summary UI | `b066d43` | — |
| 11 | Month close/lock/reopen/carry-forward | `40070b2` | 106 |
| 12 | Immutable audit log API + diff timeline UI | `cc1f8a8` | 113 |
| 13 | Settings, formula-safe CSV, JSON backup, legacy v2 importer, WhatsApp share | `4c75dcb` | 123 |
| 14 | Manual bKash/Nagad Pro billing + super admin panel | `f24ab8a` | 134 |
| 15 | Bengali landing, PWA manifest/SW, legal pages | `df2f531` | 141 |
| 16 | Security hardening, CI, Playwright audit, production deploy | `3df3b17` | 144 + Playwright 24 |
| Hotfix | firebase-admin serverless ESM fix (`jose` override) + COOP header | `232f019` | 147 |
| 17 | Mobile-first fintech UI/UX overhaul | `aae89ad` | 147 + Playwright 24 |
| 18 | DashboardShell + deposits 10/10 UI overhaul | `4dfe78d` | 149 + Playwright 42 |
| 18.1 | Overflow hotfix (min-w-0 / overflow-x-clip) — shipped inside Task 19 | (Task 19 commit) | 149 |
| 19 | Shared Feedback primitives + meals/expenses/bills 10/10 UI | `0d519d7` | 149 + Playwright 42 |
| Hotfix 19.1 | Repo docs (AGENTS.md + docs/) + hamburger drawer navigation + solid segmented chips | `38765d7` | 149 + Playwright 42 |
| 20 | Mobile header avatar fix (compact month pill <sm) + members/summary 10/10 UI | `6435cd1` | 149 + Playwright 42 |
| 21 | Minimalist navbar + globals header-rule fix + audit/billing/settings/admin 10/10 UI (final milestone) | `5de70ed` | 149 + Playwright 42 |
| 22 | Dynamic PlatformConfig (plan/billing, super-admin editable) + join claim/invite preview + WhatsApp onboarding | `648af17` | 160 + Playwright 42 |
| Hotfix 22.1 | Sidebar & mobile drawer scroll glitch (body scroll lock, pinned header/footer, nav-only scroll, no drawer backdrop-blur) | `d9c890e` | 160 + Playwright 42 |
| 23 | Production hardening & lifecycle: landing live PlatformConfig pricing (ISR 60s + defaults fallback), Bengali 404/error/global-error, robots/sitemap SEO, invite rotation, leave mess (sole-manager 409), soft-archive mess (archivedAt filtered from list/access/join/preview), settings danger zone, mess-creation cap 10 + rate limit; fixed pre-existing Playwright failures (landing header touch targets <40px after Task 21 header-CSS removal, expected unauthenticated /api/auth/me 401 console noise filtered in spec) | (this commit) | 173 + Playwright 42 |
| 24 | Promote `v3-saas` to `main` (`legacy-v2` backup, Vercel production branch switch) | — | 173 + Playwright 42 |
| 25 | Production audit hardening: /api/health 503 degraded when DB error/unconfigured (200 only connected), README google-redirect links replaced with direct/relative URLs, ARCHITECTURE production branch main, playwright.config machine path removed (PW_CHROME_PATH env only, webServer probe `/`), zero-meal-with-bazaar month-close guard (400 ZERO_MEALS_WITH_BAZAAR), CI Playwright Chromium install + test:e2e | `4ebb8f4` | 178 + Playwright 42 |
| 26 | Accounting integrity: Month.carryForwardSourceMonthKey tracked; close blocks reconciliationDeltaPaisa≠0 (409 RECONCILIATION_MISMATCH), carry-forward sets source, re-close without carry-forward clears stale next-month balances (409 if next locked); reopen blocked when next month locked (assertCanReopenMonth), clears next carry-forward incl. legacy fallback, audit/response clearedNextMonthCarryForward | `24c18c9` | 186 + Playwright 42 |
| 27 | Collapsible desktop sidebar md/lg: PanelLeftClose/Open toggles (aside header + top header md+), localStorage messmeal-sidebar persisted, slide-out -translate-x-full + inert/aria-hidden when closed, content padding md:pl-56 lg:pl-64 ↔ md:pl-0 transition, mess popover left offset adapts (md:left-4 closed); mobile drawer unchanged | `f78a1dc` | 186 + Playwright 42 |
| Hotfix 27.1 | Single sidebar toggle: duplicate aside-header PanelLeftClose removed, only top-header md+ toggle remains (Bengali aria-labels, aria-expanded/controls) | `f398be3` | 186 + Playwright 42 |
| 28 | Member live card + month-end projection (lib/projection pure, আমার হিসাব card, আনুমানিক strip, summary myMembershipId, own-row highlight), bill payout tracker (Bill.isPaid/paidAt, PATCH toggle + audit, বাসা ভাড়া chip first, পরিশোধিত ✓/বাকি badge + পরিশোধিত X/Y pill), settlement checklist (Month.settledTransferKeys, PATCH settlement-checks open+locked atomic $addToSet/$pull + audit, সম্পন্ন ✓/বাকি toggles + সম্পন্ন X/Y, amount-keyed invalidation); core ledger/settlement/month-close math untouched | `8b85666` | 196 + Playwright 42 |

| 29 | Mess transparency suite: receipt/memo photo on expenses+bills (canvas compress ≤900px WebP/JPEG q0.62 ≤180KB, data-URL ≤240k chars validated, মেমো দেখুন lightbox, audit payloads carry hasReceipt only), personal formula breakdown slip (MemberBreakdownModal from dashboard/summary rows + বিস্তারিত রসিদ, WhatsApp/কপি), entry dispute flags (EntryFlag model, flags GET/POST/PATCH tenant-isolated, প্রশ্ন করুন + সমাধান ✓, audit), bazaar duty roster (BazaarDuty model, duties GET/POST single+bulk/PATCH/DELETE, খরচ ও বাকি \| বাজার ডিউটি tab, অটো-রোটেশন, সম্পন্ন/মিস counts); core ledger/settlement/month-close math untouched | `6b0438e` | 216 + Playwright 42 |

| 30 | Unified mobile-first UI overhaul: Primitives (Button/Card/Badge/SegmentedControl/StatStrip/PageHeader), locked radii rounded-xl buttons/inputs + rounded-2xl cards + rounded-full badges/avatars only, StatStrip 3-col KPI (meals/expenses/bills/deposits/members/admin, লিংকড label), duplicate accordion removed, 2-tier action bars, filter chips flex-wrap, /join centered card, shimmer Skeleton + loading.tsx all dashboard/admin routes, RouteProgressBar + fade-in, keepPreviousData month queries, deposits cumulative verified running total fix (lib/deposit-running + test), meals save bar sticky bottom-3, Bengali digits formatBDT; core math untouched | `99b756d` | 218 + Playwright 42 |

| 31 | Final flagship mobile polish: members single top toggle (no duplicate accordion), meals quick-date/stepper rounded-xl + tactile scale, filter chips standardized rounded-xl h-9 px-3 text-xs (expenses/deposits/audit/admin), admin numeric inputs Bengali digits, login min-h-dvh my-auto px-5 py-6 card, compact h-8 ghost card-footer actions, tap-highlight transparent, slide-in-left/bottom + backdrop-in cubic-bezier motion (drawer/sheets/modals, reduced-motion), glass header bg-background/85 backdrop-blur-lg, PageHeader/StatStrip density + dark contrast; core math untouched | `8eea4da` | 221 + Playwright 42 |
| 32 | Card/button layout reorganization + dark polish + human-readable audit log: Bengali field/enum labels, noise/ObjectId filtering, creation key-value list + stacked rose→emerald diff (no 3-col table), single footer bar expense/bill (মেমো/প্রশ্ন left, সম্পাদনা/মুছুন right), member/invite structured button grids + truncate invite URL, PageHeader CTA top-right, meals nowrap tabs/full-width date/grid quick actions, color-scheme light/dark; core math untouched | `26abbfe` | 228 + Playwright 42 |
| 33 | Micro-detail pixel perfection (16 issues): Bengali audit time periods (ভোর/সকাল/দুপুর/বিকাল/সন্ধ্যা/রাত), audit chips single scroll strip, stacked আগে/পরে diff labels, audit PageHeader meta badge, shortened StatStrip subs (members/meals/expenses/deposits, zero truncation 360px), invite box border, meals save-bar nowrap + centered date navigator + right-aligned steppers + short Bengali date, PageHeader title/CTA one row badges+subtitle below, expense/bill titles line-clamp-2, Pencil/Trash2 size-3.5 footer icons site-wide, StatStrip text-sm@360 currency breathing room, compact filter chips; core math untouched | `603729b` | 230 + Playwright 42 |
| 34 | Customizable meal slots + Ramadan preset: lib/meal-slots presets (regular/ramadan/two_meal) + resolve/extract/sum/normalize helpers, Mess.mealSlots + MealEntry.customSlots optional (zero migration, legacy mirror, totalMeals = slot sum), serialize resolved slots, manager PATCH mealSlots Zod (1–6, unique key) + MEAL_SLOTS_UPDATED audit, meals GET mealSlots+entry slots, bulk/self accept slots record or legacy payload, settings মিল স্লট কাস্টমাইজেশন card (3 presets, editable 1–6), dynamic meals matrix/self/log columns; accounting/settlement/month-close untouched | `08395c5` | 244 + Playwright 42 |
| 35 | Zero-h-scroll mobile meal log (stacked member rows + slot chips <md, table md+), manager-only meal writes (self-edit tab + cutoff removed, member PUT self → 403, settings cutoff field + landing copy cleaned; mealCutoffHour kept in DB), 0.25 meal step (quarterStepNumber, stepper ±0.25, breakfast default ০.২৫, settings defaults incl. ০.২৫/০.৭৫); accounting math intact + 0.25/0.75 reconciliation test | `728f966` | 241 + Playwright 42 |

| 36 | Site-wide button width/form/card consistency (Rules A–D): standalone card buttons w-full, paired actions grid-cols-2 (presets grid-cols-3), zero raw file inputs (settings JSON + receipt dashed Bengali pickers, sr-only input), zero truncated button labels; settings invite same-row copy, short preset labels (সাধারণ/রমজান 🌙/দুই বেলা), single slot header + grid-cols-[1fr_5.5rem_2.5rem] rows, backup grid + full JSON, WhatsApp/danger w-full, share totalMeals Bengali digits; summary share/close/reopen w-full, billing copy/submit w-full, admin TrxID/sender right-aligned copy + approve/reject grid-cols-2 + save w-full, form submit/cancel equal grids (expenses/bills/deposits/baki/flags/bazaar), 404 grid-cols-2, offline rounded-xl w-full, onboarding/join rounded-xl w-full; core math untouched | `670d63a` | 245 + Playwright 42 |

| 37 | Shopper-submitted itemized bazaar workflow: Expense.approvalStatus (default verified, zero migration) + items[≤40] + submittedBy/reviewedBy/reviewedAt/rejectionReason; member POST forces pending + own personal payer (EXPENSE_SUBMITTED), manager verified as before; ledger/month-summary exclude pending/rejected + pendingExpensesCount/Paisa, month-close blocks PENDING_EXPENSES_EXIST; review endpoint approve→verified + auto-complete matching scheduled BazaarDuty (same transaction) / reject→rejected; member edit/delete own pending only; UI member "+ বাজার জমা দিন" + আইটেম লিস্ট builder with auto-sum, duty-tab shortcut pre-filled today, manager যাচাইয়ের অপেক্ষায় queue (items/receipt/approve-reject grid-cols-2), pending/rejected badges, collapsible বাজার লিস্ট, dashboard pending-expense banner; accounting math preserved | `20ecb9c` | 254 + Playwright 42 |

| 38 | Performance & 60fps mobile: read-only GET/HEAD session verify local (checkRevoked=false, mutations keep revocation), lean+select user (firebaseUid unique index), lean RBAC parallel; React Query warm cache (stale 60s/gc 10m/no focus refetch/retry 1, auth+mess stale 5m, keepPreviousData kept, mutations still invalidate); activeMessId persisted localStorage messmeal-active-mess (parallel page queries, validated), nav pointerdown/hover prefetch exact page keys; receipt lazy-load (list aggregate $project receiptImage out + hasReceipt, GET [id]?receipt=1 tenant-scoped no-store, chip/edit-form on-demand fetch, untouched receipt omitted on edit; 10×150KB receipts list 1,501,061→651 bytes); mobile header solid bg-card/95 (blur md+ only), drawer will-change-transform, transform/opacity motion, /api Cache-Control private,no-store; RBAC/tenant/accounting untouched | (this commit) | 264 + Playwright 42 |
| 39 | Critical QA bug fixes: mess-switch cross-tenant leak fixed (keepPreviousMonthOnly placeholder — previous data only within same messId, month switch stays smooth; stored active-mess id revalidated/overwritten once messes load; logout + archive clear ACTIVE_MESS_STORAGE_KEY, logout queryClient.clear()); admin অনুমোদিত tab 500 fixed (import @/models/Mess in admin payments, @/models/User in audit route for cold-start populate); stale UI fixed (cache:no-store client fetches, admin decide removes item from pending cache + refetchQueries + billing/messes invalidation, buttons disabled while pending, billing/bills/deposits/meals/expenses/members await invalidateQueries refetchType active); audit month filter includes monthId:null events (member added/left, mess created, invite rotated, pro activated) within Asia/Dhaka month boundaries, all remaining English field keys Bengali + Bengali digits; polish P3–P6/M4–M6/J1–J2/L1–L2 (pro expiry only on active, admin note on billing history, renewal note + single method number box, emerald approve confirm, no কোনো মেস নেই flash, মিল রেট/মেস ফান্ড/আগের জের labels + ৳৫৪.৫০, member name email-prefix fallback, join preview alreadyMember + /join home/login links, privacy/terms date+contact+TrxID retention); core accounting/settlement/month-close math untouched | (this commit) | 274 + Playwright 42 |

## Page status (19 routes)

| Route | Status |
| --- | --- |
| `/` (landing) | ✅ Done (Task 15/17) |
| `/login` | ✅ Done (Task 17) |
| `/join` | ✅ Done |
| `/join/[code]` | ✅ Done |
| `/privacy` | ✅ Done (Task 15) |
| `/terms` | ✅ Done (Task 15) |
| `/offline` | ✅ Done (Task 15) |
| `/onboarding` | ✅ Done (Task 17 polish) |
| `/dashboard` | ✅ Done (Task 17 hero) |
| `/dashboard/meals` | ✅ Done (Task 19) |
| `/dashboard/expenses` | ✅ Done (Task 19) |
| `/dashboard/bills` | ✅ Done (Task 19) |
| `/dashboard/deposits` | ✅ Done (Task 18 + 18.1 + shared Feedback in 19) |
| `/dashboard/members` | ✅ Done (Task 20) |
| `/dashboard/summary` | ✅ Done (Task 20) |
| `/dashboard/audit` | ✅ Done (Task 21) |
| `/dashboard/billing` | ✅ Done (Task 21) |
| `/dashboard/settings` | ✅ Done (Task 21) |
| `/admin/payments` | ✅ Done (Task 21) |

**ALL 19/19 routes ✅ Done (Task 21).**

## Guardrails (apply to every UI task)

- **Overflow:** every grid/flex item holding an `overflow-x-auto` scroller
  MUST have `min-w-0`; forms `min-w-0 overflow-hidden`; date/select inputs
  `min-w-0 max-w-full`; no `-mx-1` chip scrollers (use `w-full min-w-0`);
  shell outer `overflow-x-clip`, `main` `min-w-0`. Zero horizontal overflow
  at 360/375/390/768/1280/1440/1920.
- **No data loss:** form fields reset ONLY in mutation `onSuccess`
  (via `formResetKey`), never synchronously in `onSubmit`; API errors
  preserve all typed inputs.
- **Dates:** every month-scoped date input gets both
  `min={`${monthKey}-01`}` and `max={lastDayOfMonth(monthKey)}`
  (import from `@/lib/date`, never duplicate the helper).
- **Zero `window.confirm`** — use shared `ConfirmDialog` from
  `@/components/ui/Feedback` (`role="alertdialog"`, Escape + backdrop close).
- **Toasts:** shared `useToast` + `ToastBanner` (tone success/error,
  `role="status"`, timer-ref cleared).
- **Touch targets:** interactive elements `min-h-10`/`min-h-11` (≥40px).
- **Copy:** pure Bengali, zero Banglish (no "Save/Edit/Update/Mess Fund" —
  use সংরক্ষণ/সম্পাদনা/মেস ফান্ড). Brand names (bKash/Nagad/Rocket/TrxID) stay.
- **Search:** case-insensitive (lowercase both haystack and query),
  `Search` icon + clear `X` button, `min-h-11`.
- **Design system:** `rounded-2xl` cards, `shadow-xs`, `tabular-nums`,
  fintech page header (title + subtitle + month pill + role badge),
  3-KPI row, sticky 2-column desktop layout (`lg:grid-cols-[400px_1fr]`),
  layout-matched skeletons instead of "লোড হচ্ছে…" text, accessible inline
  Bengali validation (`htmlFor`/`aria-invalid`/`aria-describedby`).
- **Mobile header (360px):** minimalist borderless navbar (Task 21) —
  ghost hamburger + ghost mess title (role dot + full bold truncating
  name) + mobile month chip (CalendarDays + short month, arrows hidden
  `< sm`) + avatar `size-9 shrink-0` — avatar must never clip;
  Playwright asserts header buttons within `innerWidth`. NEVER unlayered
  `header a/button` CSS in globals.css (overrides Tailwind utilities).
- **Mobile navigation:** hamburger slide-over drawer matching the desktop
  sidebar (brand + NAV + আরও/DESKTOP_MORE + mess card, Escape/backdrop/link
  close). NO mobile bottom nav bar, NO center FAB, NO quick/more sheets.
- **Chips & segmented controls:** NEVER `ring-2 ring-offset-1` inside
  scrollers (clips). 2–3 options = segmented control
  (`grid grid-cols-2/3 gap-1 rounded-xl bg-muted/70 p-1`, active
  `bg-emerald-600 text-white shadow-xs`); 4+ options = `flex flex-wrap gap-2`
  solid-fill pills (brand fills for payment methods).
- **Never break:** API contracts, accounting math, auth, existing unit tests.
  Verify every task: typecheck + lint + unit tests + build + Playwright.
