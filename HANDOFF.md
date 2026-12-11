# Handoff — Artsome Creations

> Last session: 11 Dec 2026 · branch `main` · last commit `2b06a0a` · working tree clean, sab push ho chuka.

---

## 1. Abhi ka haal (kya chalta hua cheez hai)

### Live
- **Cloudflare Pages** — `main` se auto-deploy: https://artsome-creations.artandsaieen.workers.dev/
- **Supabase (online)** — project `fwedoiyctkvntfgdagaf`, 20 migrations, history synced

### Bana hua (is repo mein)
| Cheez | Kahan | Halat |
|---|---|---|
| App shell / frame, computer + phone menu | `src/components/shell/*` | live |
| Chat + brief wizard + lead cards | `src/components/chat/*`, `brief/*` | live |
| Quote panel + Sale Lead approval + Client quote | `chat/quote-panel.tsx`, `quote-approval.tsx`, `client-quote.tsx` | live (nakli Supabase se check) |
| Order / advance / payment proof + invoice | `chat/client-order.tsx`, `payments/*`, `invoice-print.tsx` | live |
| Studio settings: Services, Shifts, Costs, Payments, Access | `src/components/settings/*` | live |
| Kharcha (expenses + team + Rs/hr) | `settings/costs-tab.tsx`, `src/lib/costs.ts` | live |
| **Service Work Steps (10–11 Dec)** | `supabase/migrations/20261210100000_service_work_steps.sql`, `src/lib/service-form.ts`, `settings/service-panel.tsx` | **DB online lagi + smoke test pass + UI screenshot se check** |

### Service Work Steps — kya kya hai
- DB: `service_work_steps` table (step name, hours, per: order/unit/character/background/drawing/every_n, every_n), RLS (owner/admin/sales_lead/salesperson/pm read; client nahi), `save_service` mein validation + per-unit hours (`unit` + `every_n/n`) aur fixed order hours.
- UI: Settings → Services → kisi service par click. Steps ke upar titles **Step | Hours | Applies to**; step hone par manual "per item hours" box chhup jata hai aur niche line aati hai: *"Per second: 0.2 h from these steps · Plus 4 h on every order"*.
- Mobile: har step ka naam apni line par, niche hours / applies to / delete.
- Online verification (11 Dec): rolled-back test pass — `steps=4 hpu=0.70`, validation `22023`, PM 4 rows / client 0 rows, steps clear karne par manual hours `3.50`.

### Code quality
- `npm run check` **pass** (lint 13 warnings, typecheck, tests, build).
- `npm run db:test` is Windows PC par **nahi chalta** (Docker/Postgres/pgTAP nahi). Docker/Postgres wale PC par chalao. Online rolled-back test is ki jagah use hua.
- **Playwright installed**: `npm run shot` → `docs/ui-shots/`. Tareeqa `docs/lessons/L-005-ui-check.md` mein. App **`localhost:3000`** se kholo, `127.0.0.1` se nahi (warna hydration/HMR block hoti hai).

---

## 2. Agla kaam (tarteeb se — `STATUS.md` ka Plan)

1. **6b-3 ka asal accounts se online test** ← AGLA QADAM. Owner asal accounts se login kare (Owner / Salesperson / Sale Lead / PM / Client) aur chala kar dekhe: lead → chat → brief → quote → approve → client accept → order → advance screenshot → "Mil gaya" → project start. Jo toote, `STATUS.md` ke "Abhi ka kaam" mein likho aur fix karo.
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
- Migration history mein pehle se entry ho magar schema na ho to `db push` usse skip kar deta hai — online query se check karo (`to_regclass`).
- Secrets chat/commit mein nahi. UI text dono files mein: `src/lib/i18n/en.ts` + `ur-latn.ts`.
- UI badle → `npm run shot` se screenshot; logic/DB badle → test/script.

---

**Next agent: `STATUS.md` ka "Agla qadam" = 6b-3 online test (owner ke accounts chahiye). Code ki taraf se koi kaam pending nahi hai.**
