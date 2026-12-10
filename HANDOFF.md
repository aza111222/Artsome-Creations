# Handoff Note — Artsome Creations

## Current State (as of 11 Dec 2026)

### ✅ Completed & Live
- **Studio Settings** — Services, Working Hours, Payments, Access sections with own URLs
- **Frame "Version D"** — Top bar + menu + second sidebar in menu color, only work area cream
- **Computer Menu** — Supabase-style: 69px icon bar, opens on hover OVER page; header toggle only for second sidebar
- **Phone Menu** — Bottom sheet, Studio settings inside same sheet, dim fades slowly on close
- **Kharcha (Expenses)** — monthly expenses + team (salary, daily hrs, work days, artist toggle) → Studio Rs/hr; Permanent / Contract / Freelancer
- **Rates / Price Lists / Payments (6b-2)** — rates tab, packages, payment methods, invoice, quote → order flow
- **Service Work Steps (10–11 Dec)** — `service_work_steps` table + per-step hours, `ServicePanel` UI, per-unit hours math in `service-form.ts`, EN/Roman Urdu text
  - Online DB: migration `20261210100000_service_work_steps.sql` applied 11 Dec via Management API (history entry pehle se tha magar table maujood nahi thi — dobara lagayi)
  - Bug fix: `save_service` ka `ws` alias ambiguity (`42702`) — ab `st(step, ord)`
  - Verify: online rolled-back smoke pass (steps=4, hpu=0.70, validation 22023, PM 4 rows / client 0 rows, clear → 3.50)
  - UI (11 Dec): steps ke upar titles (Step | Hours | Applies to), steps hone par manual "per item hours" box nahi dikhta (total niche line mein), mobile par name apni line par. Screenshots: `docs/ui-shots/panel-steps*.png`

### 📦 Database (Supabase: fwedoiyctkvntfgdagaf)
- 20 migrations, online history sync; public tables incl. `service_work_steps`, `service_production_hours`, `quotes`, `orders`, `payment_methods`, `studio_shifts`, `team_costs`
- Credentials: `.env.local` → `NEXT_PUBLIC_SUPABASE_URL` (local 54321) + `SUPABASE_DB_PASSWORD` (asal mein Management API access token, `sbp_...`)
- Online SQL chalane ka tareeqa: `POST https://api.supabase.com/v1/projects/<ref>/database/query` with `Authorization: Bearer <token>`

### 🔧 Code Quality
- `npm run check` passes: lint (13 warnings), typecheck, tests, build
- `npm run db:test` nahi chalta — is Windows PC par Docker/Postgres/pgTAP nahi (Linux `scripts/db-test/run.sh` ya Docker wala PC chahiye)
- **Playwright** is repo mein hai (`@playwright/test` + Chromium): `node scripts/ui-check/fake-supabase.mjs`, phir `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fake-key npx next dev -p 3000`, phir `npm run shot` (screenshots `docs/ui-shots/`). App `localhost:3000` se kholo, `127.0.0.1` se nahi (HMR/hydration block hoti hai).

### 🌐 Live Site
- Cloudflare Pages auto-deploy from `main` — https://artsome-creations.artandsaieen.workers.dev/

---

## Next Task: 6b-3 online test (asal accounts se)

1. Owner asal accounts se login kare (Owner / Sales / PM) aur lead → chat → quote → order flow chalaye.
2. Jo toote woh `STATUS.md` ke "Abhi ka kaam" mein likho, phir fix.
3. Uske baad plan item 2: "Send to sales" + brief reference images.

**Key files:** `src/components/chat/*`, `src/lib/quote.ts`, `src/lib/order.ts`, `supabase/migrations/20261203170000_quotes.sql`, `20261204090000_orders.sql`

---

## Rules Reminder (from AGENTS.md)
- Roman Urdu, short answers; ek waqt mein ek task; har chhote qadam ke baad `wip:` commit
- Pehle online migration (owner ijazat), phir main merge
- No secrets in chat/commits
- Session end: HANDOFF.md + STATUS.md + `node scripts/progress.mjs` + commit + push
