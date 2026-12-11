# Handoff — Artsome Creations

> Last session: 11 Dec 2026 · branch `main` · last commit `7e5e18b` (simpler service panel) · working tree clean, sab push ho chuka.

---

## 1. Abhi ka haal (kya chalta hua cheez hai)

### Live
- **Cloudflare Pages** — `main` se auto-deploy: https://artsome-creations.artandsaieen.workers.dev/
- **Supabase (online)** — project `fwedoiyctkvntfgdagaf`, 21 migrations, history synced

### Bana hua (is repo mein)
| Cheez | Kahan | Halat |
|---|---|---|
| App shell / frame, computer + phone menu | `src/components/shell/*` | live |
| Chat + brief wizard + lead cards | `src/components/chat/*`, `brief/*` | live |
| Quote panel + Sale Lead approval + Client quote | `chat/quote-panel.tsx`, `quote-approval.tsx`, `client-quote.tsx` | live (nakli Supabase se check) |
| Order / advance / payment proof + invoice | `chat/client-order.tsx`, `payments/*`, `invoice-print.tsx` | live |
| Studio settings: Services, Shifts, Costs, Payments, Access | `src/components/settings/*` | live |
| Kharcha (expenses + team + Rs/hr) | `settings/costs-tab.tsx`, `src/lib/costs.ts` | live |
| **Service Work Steps v2 (11 Dec)** | `supabase/migrations/20261211100000_work_steps_simple.sql`, `src/lib/service-form.ts`, `settings/service-panel.tsx` | **DB online lagi + check pass + screenshots** |

### Service Work Steps v2 — kya badla
- **Sirf 2 qism ke steps:** `Har {unit}` (har second / piece ka kaam, qty se guna) aur `Pura order` (ek dafa). `per character / background / drawing / every N` hata diye — un ki ginti kahin nahi thi, is liye woh chup-chaap ignore ho rahe the (owner ki shikayat).
- **Manual "ghante" box khatam:** har service mein kam az kam ek step. Purani 9 services ke liye migration ne `Kaam` naam ka step banaya (purane ghante).
- **Ek hi summary line (steps ke neeche):** "Ek second: 2.8 ghante ka kaam · Pura order (ek dafa): 4 ghante". `+ Work step add karein` button last step ke neeche, summary se pehle.
- **Prices (per second):** legend aur hint batate hain ke har qeemat ek second ki hai; neeche cost line "Ek second ka kharcha: Rs 2,618 (2.8 ghante × Rs 935)" + per-order cost line.
- **Ek hi loss warning** (pehle PKR aur USD do box aate the — ab PKR wala, warna USD wala).
- **Misal box hata diya:** owner ne kaha 49 ghante vs 13 ghante ka confusion barh raha tha; ab per-unit aur per-order hi dikhte hain (project totals quote page par).
- **Package discount, File types, Visibility** ab ek toggle ke andar (panel aadha). Package step mein error ho to khud khul jata hai.
- **Per-order ghante sach mein ginte hain:** DB mein `service_production_hours.fixed_order_hours`, `price_quote` mein `work_hours = qty × per-unit + per-order` → delivery date aur kharche dono mein.
- `per minute` sirf us service ke liye dikhta hai jo pehle se minute par bikti ho (nayi service: sirf per second / per item).
- **`every_n` column DB mein bachi hui hai** (purana live build use padhta hai) — naya build deploy hone ke baad cleanup migration se hata sakte hain.

### Code quality
- `npm run check` **pass** (lint 13 warnings, typecheck, 93 tests, build).
- `npm run db:test` is Windows PC par **nahi chalta** (Docker/Postgres/pgTAP nahi).
- **Playwright**: `npm run shot` → `docs/ui-shots/`. Options: `SHOT_TAG=-phone` (mobile), `SHOT_LANG=ur` (Roman Urdu), `SHOT_DARK=1` (dark), `SHOT_W/SHOT_H`. App **`localhost:3000`** se kholo, `127.0.0.1` se nahi. Tareeqa `docs/lessons/L-005-ui-check.md` mein.

---

## 2. Agla kaam (tarteeb se — `STATUS.md` ka Plan)

1. **6b-3 ka asal accounts se online test** ← AGLA QADAM. Owner asal accounts se login kare (Owner / Salesperson / Sale Lead / PM / Client) aur chala kar dekhe: Settings → Services (steps + Misal box) → lead → chat → brief → quote → approve → client accept → order → advance screenshot → "Mil gaya" → project start. Jo toote, `STATUS.md` ke "Abhi ka kaam" mein likho aur fix karo.
2. **6b-3 baqi** — "Send to sales" button + brief reference images.
3. **6b-4** — "New lead" form.
4. **6b-5** — Sale Lead team page.
5. **6b-6** — Reports.
6. **Task 7** — PM → Artist → tasks → timer → reviews.

---

## 3. Naye agent ke liye pehla message (copy-paste)

```text
Repo: https://github.com/aza111222/Artsome-Creations

Pehle yeh steps karo (is order mein):
1. git pull --ff-only
2. AGENTS.md, STATUS.md, HANDOFF.md (agar maujood ho), MEMORY.md (sirf index), SKILLS.md parho
3. git status, git diff --stat, git log -5 --oneline dekho

Agar pichla agent limit par achanak ruka ho to git diff dekh kar wahin se continue karo.
Sirf STATUS.md ke "Agla qadam" par kaam karo. Poori repo scan mat karo.
```

---

## 4. Useful commands / gotchas

- `npm run check` — lint + typecheck + test + build (build ke liye `.next`/`node_modules` writable hone chahiye).
- `npm run shot` — nakli Supabase par screenshots (pehle fake server + next dev, tareeqa `L-005` mein).
- Online DB par SQL: `.env.local` ke `SUPABASE_DB_PASSWORD` mein **access token** hai (`sbp_...`), DB password nahi. Isse `POST https://api.supabase.com/v1/projects/<ref>/database/query` chalta hai (Bearer token). `supabase db push` ke liye asal DB password chahiye.
- **Rolled-back test:** poora migration file + asserts ek hi query mein `begin; … rollback;` ke saath bhejo; phir `information_schema` se check karo ke kuch nahi badla. `active_role()` ko transaction ke andar `create or replace … select 'owner'` karke owner ban sakte hain (rollback se wapas).
- Data abhi **farzi/temporary** hai (owner ne 11 Dec kaha): tables/data delete kar sakte hain, magar **pehle poochh kar**.
- Migration history mein pehle se entry ho magar schema na ho to `db push` usse skip kar deta hai — online query se check karo (`to_regclass`).
- Secrets chat/commit mein nahi. UI text dono files mein: `src/lib/i18n/en.ts` + `ur-latn.ts`.
- UI badle → `npm run shot` se screenshot; logic/DB badle → test/script.

---

**Next agent: `STATUS.md` ka "Agla qadam" = 6b-3 online test (owner ke accounts chahiye). Code ki taraf se koi kaam pending nahi hai.**
