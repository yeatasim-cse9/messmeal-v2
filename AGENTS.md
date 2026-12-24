# AGENTS.md — Messmeal v3 (single source of truth)

Read this first, then `PROGRESS_CHANGELOG.md`, before any task. Update the
changelog (and these docs if structure/rules change) in the same commit.

## Identity
- Product: Messmeal — multi-tenant bachelor-mess meal & expense SaaS for
  Bangladesh. Bengali-first UI, manual bKash/Nagad Pro billing.
- Live: https://messmeal-v2.vercel.app · Repo: yeatasim-cse9/messmeal-v2
- Branch: `main` is now the production SaaS branch (promoted from `v3-saas`
  in Task 24). The original v2 HTML prototype is preserved forever on the
  `legacy-v2` backup branch (and in `legacy/v2-prototype/`). Work on `main`
  unless Yeatasim names another branch. Owner/super admin:
  yeatasim.cse9.bu@gmail.com.
- Note: "MessMeal" name is taken by another product — rename before selling.

## Stack
Next.js 16 App Router + React 19 + TypeScript (strict) + Tailwind CSS v4 +
MongoDB/Mongoose 9 + Firebase Auth (client + Admin SDK) + TanStack Query +
Zod + Lucide icons. Node 22.x. Tests: Vitest (unit) + Playwright (responsive).
`jose` is overridden to 5.10.0 for jwks-rsa (firebase-admin ESM crash fix) —
do not remove the override.

## Workflow (every task)
1. Read `PROGRESS_CHANGELOG.md` + relevant docs below.
2. Execute ONLY the named task; preserve API contracts, accounting math, auth.
3. Verify: `npm run typecheck && npm run lint && npm test && npm run build`
   and Playwright responsive audit. Report exact counts.
4. Update `PROGRESS_CHANGELOG.md` in the same commit; commit on `main`
   with the task's exact message; push; verify live 200s after Vercel deploy.
5. Never commit secrets/`.env.local`/zips. Env var NAMES only in docs.

## Docs
- `docs/ARCHITECTURE.md` — folders, models, auth, accounting, API, security, infra.
- `docs/DESIGN_SYSTEM.md` — tokens, navigation, components, Bengali copy rules.
- `docs/ROADMAP.md` — tasks 1–21 + backlog.
