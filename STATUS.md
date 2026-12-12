# STATUS — roz ka haal (70 lines se kam)

<!-- progress:auto -->
**Progress:** Task 8/9 (89%) · Plan 0/6 (0%)
<!-- /progress:auto -->

> Percent checkboxes se compute hota hai. Manually change mat karo.
> Har chhote qadam ke baad: `[ ]` → `[/]` → `[x]`.

## Plan (tarteeb; kaam khatam hote hi `[x]`)
- [ ] 1. 6b-3 ka asal accounts se online test
- [ ] 2. 6b-3 baqi: "Send to sales" + brief reference images
- [ ] 3. 6b-4: "New lead" form
- [ ] 4. 6b-5: Sale Lead team page
- [ ] 5. 6b-6: Reports
- [ ] 6. Task 7: PM → Artist → tasks → timer → reviews

## Abhi ka kaam (har chhote qadam ke baad overwrite)
- (12 Dec) Task/branch: `claude/services-redesign-*` — Services/Costs/Test order redesign (board: "Artsome Services redesign board" artifact, Aza ne approve kiya).
- Phase 1 ho gaya: DB (online, additive) `20261212100000_profit_settings.sql` (target profit %, lowest profit %, revision % studio-wide + `save_profit_settings`); Services list = Price | Minimum (USD chhota field ke andar) | Cost | Profit chip + min % | Package; strip mein Target profit + Revisions; PKR/USD toggle hat gaya; panel: summary (revisions line + sample order), Price + profit under boxes, "For 35% profit" suggestion, USD ek line + Change, add-ons UI hidden (data waisa hi); Costs page simple; Test order mein "Artists on it" (1/2/3); remove X = 28px circle on hover (44px tap) + Undo.
- Phase 2 baqi (Aza ka plan): Tasks library tab (Name, Part, Counts per second/once, hours 10 s ke liye type), panel mein steps library se (hours read-only), Difficulty (Simple/Medium/Hard x1/x1.3/x1.7 per Part), Salesperson quote mein extra steps, phone par swipe-to-remove (soft red full-height block, option 3). DB changes online se pehle Aza ki ijazat (12 Dec ko di thi: "DB ke liye meri permission hay, go ahead").
- Task/branch: Costs + Services + Edit panel + Test order (owner ki nayi spec, `main`)
- Aakhri commit: `1b61de0` (order prices + add-ons + productive rate + test order) + utilization bar brand colour
- Ho chuka:
  - **DB online:** `service_rates/rate_floors` mein per-order price + minimum (PKR/USD), `service_production_hours.revision_buffer_pct` (default 10), nayi table `service_addons` (naam, ghante, animation %, price, minimum), 4 non-productive hours `studio_numbers` mein, `studio_hour_cost()` ab **productive ghante** par (scheduled − non-productive) + utilization. Rolled-back test pass, phir apply.
  - **Costs page:** "One productive hour costs" card, Costs/Salaries/Productive-scheduled, **Artist productivity utilization** bar (4px) + arrow se 4 inputs (Chhutti/Eid, Equipment, Idle, Meetings) + Save. "Every open office hour" line hat gayi.
  - **Services page:** `Test order` button; naam ke neeche `per second + Rs 14,000 per order`; `Studio cost per hour` Costs se (Rs 785). Edit/rate strip waisi hi.
  - **Edit panel:** work steps (Per unit / Per order), **Revision buffer %** (10), summary `Ek second: 3.08 h = Rs 4,343 · Every order 4.4 h`, **Prices: Per second + Per order** (PKR/USD, min), **Add-ons** (naam, ghante, Animation +%, price, min) collapsible.
  - **Test order panel (naya):** service, qty, add-ons (qty), hours breakdown (Animation, Pura order, Add-ons, buffer, total + din), client price, minimum, studio cost, profit/loss, doosri currency. Kuch save nahi hota. `M = 1 + Σ(qty × animation%)` sirf per-unit hours/price/minimum par lagta hai.
  - **Quotes/orders/invoices is round mein nahi chhue** (owner: agla round).
- Chal raha: Owner ke OK ka intezaar (naye screens dekh kar).
- Qadam:
  - [x] Migration (rolled-back test + online apply)
  - [x] Types + `orderMath` + tests (95 pass)
  - [x] Edit panel: buffer, per-order prices, add-ons
  - [x] Costs page: productive rate + utilization + details
  - [x] Services page: Test order button + per-order subline
  - [x] Test order panel (naya)
  - [x] `npm run check` pass + screenshots (EN/UR/phone)
  - [x] Save ke baad badalne wale numbers brand colour mein flash (Costs page: rate, stats, totals, har row)
  - [ ] Owner naye screens check kare; phir quote round
- Agla qadam: Owner naye screens check kare; phir **quote round** — per-order price + add-ons quote ki default price mein judein, salesperson ko cost/minimum na dikhe, purane quotes/invoices na badlein.
- Open sawal: none

## Ho chuka (mukhtasar)
- Chat + brief + quote + approval + client quote + order/advance/invoice; Studio settings (Services, Shifts, Costs, Payments, Access); Kharcha; Service Work Steps v2; ab per-order prices, add-ons, revision buffer aur productive-hour rate.
- Tooling: `npm run check`, `npm run shot` (`SHOT_LANG=ur`, `SHOT_DARK=1`, `SHOT_TAG`), online DB SQL ka tareeqa `HANDOFF.md` mein.

## Baqi kaam
- Plan 1–6 upar (6b-3 online test se shuru) + quote round (upar "Agla qadam").
- `every_n` column DB mein bachi hui hai (purana build) — cleanup baad mein.
- `npm run db:test` sirf Docker/Postgres wale PC par (is PC par nahi).
