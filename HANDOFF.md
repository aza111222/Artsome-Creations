# Handoff Note — Artsome Creations

## Current State (as of 10 Dec 2026)

### ✅ Completed & Live
- **Studio Settings** — Services, Working Hours, Payments, Access sections with own URLs
- **Frame "Version D"** — Top bar + menu + second sidebar in menu color, only work area cream
- **Computer Menu** — Supabase-style: 69px icon bar, opens on hover OVER page (page never moves), header toggle only for second sidebar
- **Phone Menu** — Bottom sheet, Studio settings inside same sheet, dim fades slowly on close
- **Kharcha (Expenses) Section** — Monthly expenses list + Team (salary, daily hrs, work days, artist toggle) → auto calculates Studio Rs/hr
  - Team types: Permanent / Contract (auto-expiry) / Freelancer (fixed price per order)
  - Break setting: Shift hrs (incl break) - Break = work hrs (default 9-1=8)
  - Formula: Total Expenses ÷ Artist work hrs (break cost spread across work hrs)
  - Freelancer: fixed price goes to order cost; studio overhead (PM/Sales/Office) applied via service steps hrs × Rs 503/hr
- **Service Steps Design Mock** — Created at `service-steps-design-mock.html` (matches site theme: cream/orange, Hanken Grotesk/Outfit, 10px radius, 44px touch targets)
  - Work Steps table: Step | Hours | Charged Per (order/unit/character/background/item/drawing/every N sec)
  - Step Summary: Per-unit hrs + Fixed order hrs = Total
  - Example Order Calculator: live Duration/Characters/Backgrounds/Drawings-sec → cost breakdown, profit at Price/Min, break-even
  - Freelancer Comparison: fixed price + Studio Overhead % + Artist hrs cost → In-house vs Freelancer savings
  - Prices: PKR/USD side-by-side, USD auto-fills from PKR + 50% markup @ Rs 276/$
  - Package discounts with strikethrough pricing

### 📦 Database (Supabase: fwedoiyctkvntfgdagaf)
- Migrations applied via `supabase db push --remote` (all 20 migrations synced)
- Tables: `studio_expenses`, `team_costs`, `service_work_steps`, `services` (with work_steps JSONB), `studio_costs`, `abroad_markup`
- RLS: Owner only for Kharcha; Sales/Accountant later

### 🔧 Code Quality
- `npm run check` passes: lint (13 warnings only), typecheck, tests (91 pass), build (webpack)
- `npm run db:test` needs Docker (not on this Windows machine)
- Lucide icons work with v0.468 (downgraded from 1.84 for build compat)

### 🌐 Live Site
- Cloudflare Pages auto-deploy from `main`
- URL: https://artsome-creations.artandsaieen.workers.dev/
- Latest commit: `593f146` (lucide downgrade + install scripts approved)

---

## Next Task: Service Steps Implementation (Task 2)

**What needs building:**
1. **DB Schema** — `service_work_steps` table (or JSONB in `services`), migration
2. **Service Panel** — Replace current `hours` field with Work Steps table (see mock)
   - Step Name | Hours | Charged Per (dropdown) | Every N (conditional) | Delete
   - Auto-summary: Per-unit hrs / Fixed order hrs / Total
3. **Example Order Calculator** — In panel or Rates tab: live preview with Duration/Chars/BGs/Drawings-sec
4. **Freelancer Cost Logic** — Studio overhead % setting in Kharcha → applied to freelancer orders via service steps hrs
5. **Rates Tab** — Show cost/profit per service using work steps (already has `gain` logic in `service-form.ts`)
6. **Timer Integration (later)** — Artist timer feeds actual hrs → updates step hours → recalculates studio Rs/hr

**Design Reference:** `service-steps-design-mock.html` (open in browser, matches actual theme exactly)

**Key Files to Touch:**
- `supabase/migrations/xxxx_service_work_steps.sql`
- `src/lib/rates.ts` / `src/lib/service-form.ts` (work step types, profit calc)
- `src/components/settings/service-panel.tsx` (main panel UI)
- `src/components/settings/rates-tab.tsx` (list view with cost/profit)
- `src/lib/i18n/en.ts` (new translation keys)

---

## Rules Reminder (from AGENTS.md)
- Roman Urdu, short answers
- Design first, owner "haan" then code
- Test locally (Playwright/screenshots) → online DB → PR → merge on owner approval
- No secrets in chat/commits
- Session end: HANDOFF.md + commit + push

---

**Status:** Ready for next agent to implement Service Steps. Design mock approved as reference.