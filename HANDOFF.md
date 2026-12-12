# Handoff — Artsome Creations

> Last session: 12 Dec 2026 · PR #45 **merged** into `main` (squash 61da1ea) · branch `main`.

## 12 Dec: kya merge hua (PR #45)
- Costs / Services / Service panel / Test order redesign, Target profit + Profit column, Tasks library (Services | Tasks toggle, phone swipe-remove), Difficulty settings (Medium x1.3, Hard x1.7 + examples).
- **Quote:** har line par Difficulty per Part (Simple/Medium/Hard) aur Extra steps (Tasks se). Extra step price = cost / (1 - service ka apna profit %), price aur minimum alag. Extras unit price mein fold hote hain, purane quotes nahi badle. Code: `src/lib/quote.ts`, `quote-panel.tsx` (`DifficultyAndExtras`).
- **DB online (sab lag chuka):** `20261212100000_profit_settings`, `110000_task_library`, `120000_difficulty`, `130000_quote_difficulty_extras` (quote_lines.difficulty/extras, price_quote, save/submit/decide_quote, studio_hour_cost_calc).

## Baqi / agla qadam
1. Quote panel ka screenshot nahi liya (test page nahi hai): Aza live check kare; masla ho to theek karo.
2. Client quote / approval screens par parts + extras ki line-by-line bill dikhana (abhi sirf line editor mein).
3. Test order mein add-ons ki jagah Extra steps (shayad).
4. `quote_lines.unit_price <= 100000` check: bari PKR lines extras ke sath cross kar sakti hain.
5. Data typos (Storybaord, Frmae, Illustraition) sirf Aza kahe to.

## Deploy
Cloudflare `main` se auto-deploy karta hai; GitHub par is commit ka check "pending" tha, mere paas Cloudflare ka build log nahi.

---


## 1. Abhi ka haal (kya chalta hua cheez hai)

### Live
- **Cloudflare Pages** — `main` se auto-deploy: https://artsome-creations.artandsaieen.workers.dev/
- **Supabase (online)** — project `fwedoiyctkvntfgdagaf`, 22 migrations, history synced

### Bana hua (is repo mein)
| Cheez | Kahan | Halat |
|---|---|---|
| App shell / frame, computer + phone menu | `src/components/shell/*` | live |
| Chat + brief wizard + lead cards | `src/components/chat/*`, `brief/*` | live |
| Quote panel + Sale Lead approval + Client quote | `chat/quote-panel.tsx`, `quote-approval.tsx`, `client-quote.tsx` | live (nakli Supabase se check) |
| Order / advance / payment proof + invoice | `chat/client-order.tsx`, `payments/*`, `invoice-print.tsx` | live |
| Studio settings: Services, Shifts, Costs, Payments, Access | `src/components/settings/*` | live |
| Kharcha (expenses + team + Rs/hr) | `settings/costs-tab.tsx`, `src/lib/costs.ts` | live |
| Service Work Steps + order prices + add-ons | `supabase/migrations/20261211120000_order_prices_addons.sql`, `src/lib/service-form.ts`, `settings/service-panel.tsx` | **DB online + check pass + screenshots** |
| Test order panel (naya) | `settings/test-order-panel.tsx` | live |

### Is round mein kya bana (11 Dec, dusra hissa)
- **Rate ab productive ghanton se:** `rate = (costs + saari salaries) / artists ke productive ghante`; productive = scheduled − non-productive. Sirf artists ke ghante gine jate hain, baqi salary cost mein. 4 non-productive numbers (Chhutti/Eid, Equipment/power/net, Idle, Meetings) Owner khud bharta hai (`studio_numbers` + `save_productivity`). Card mein utilization bar (4px) + arrow se details.
- **Per-order prices:** service ke per-unit price/minimum ke sath **pura order** ka price/minimum (PKR + USD). Quote line mein ek dafa judega (next round).
- **Revision buffer %** per service (default 10): ghanton par lagta hai, per-unit aur per-order dono par.
- **Add-ons:** har service ke apne — naam, ghante, **Animation +%**, price, minimum (PKR/USD). `M = 1 + Σ(qty × animation%)` sirf per-unit hours/price/minimum par.
- **Test order panel:** kuch save nahi hota; hours breakdown + client price + minimum + studio cost + profit/loss + doosri currency.
- **Quotes/orders/invoices is round mein nahi chhue.** DB aisa bana hai ke agla round bina migration dobara kiye ho jaye.

### Code quality
- `npm run check` **pass** (lint 13 warnings, typecheck, 95 tests, build).
- `npm run db:test` is Windows PC par **nahi chalta** (Docker/Postgres/pgTAP nahi).
- **Playwright**: `npm run shot` → `docs/ui-shots/`. Options: `SHOT_TAG=-phone`, `SHOT_LANG=ur`, `SHOT_DARK=1`, `SHOT_W/SHOT_H`. App **`localhost:3000`** se kholo. Tareeqa `docs/lessons/L-005-ui-check.md` mein.

---

## 2. Agla kaam (tarteeb se — `STATUS.md` ka Plan)

1. **Owner naye screens check kare** (Costs, Services, Edit panel, Test order) — jo galat ho bata de.
2. **Quote round (foran agla):** per-order price + add-ons quote ki default price mein judein, salesperson ko cost/minimum na dikhe, **purane quotes/invoices na badlein**. Data abhi se tayyar hai.
3. **6b-3 ka asal accounts se online test** — lead → chat → brief → quote → approve → client accept → order → advance → "Mil gaya" → project start.
4. **6b-3 baqi** — "Send to sales" + brief reference images.
5. **6b-4** — "New lead" form. **6b-5** — Sale Lead team page. **6b-6** — Reports.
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
