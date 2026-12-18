# STATUS — roz ka haal (70 lines se kam)

<!-- progress:auto -->
**Progress:** Task 8/9 (89%) · Plan 1/6 (17%)
<!-- /progress:auto -->

> Percent checkboxes se compute hota hai. Manually change mat karo.
> Har chhote qadam ke baad: `[ ]` → `[/]` → `[x]`.

## Plan (tarteeb; kaam khatam hote hi `[x]`)
- [ ] 1. 6b-3 ka asal accounts se online test
- [ ] 2. 6b-3 baqi: "Send to sales" + brief reference images
- [x] 3. 6b-4: "New lead" form + lead source (invite link baqi)
- [ ] 4. 6b-5: Sale Lead team page
- [ ] 5. 6b-6: Reports
- [ ] 6. Task 7: PM → Artist → tasks → timer → reviews

## Abhi ka kaam (har chhote qadam ke baad overwrite)
- (18 Dec) Quote add-on price PR: add-on = service ka apna price (migration `20261218100000`, online "haan" ka intezar), quote editor + Edit service Add-ons card. Baqi: online apply, phir 6b-3 test (`plan/6b-3-test-steps.md`). Details `HANDOFF.md` 000000000.
- (16 Dec) 6b-4: New lead form + lead source PR (DB online `new_lead_source`). Details `HANDOFF.md` 00000000000000. Baqi: invite link.
- (16 Dec) Quote round: live refresh PR (client + salesperson panels), details `HANDOFF.md` 000000000000. Baqi: PM chunne ki screen (Owner), purane DB tests, add-on price rule (Aza).
- (15 Dec) Session band: PR #54-#59 merged. Agla qadam: Aza ka live feedback, phir quote round (design pehle). Details `HANDOFF.md` "START HERE".
- (14 Dec baad) Edit service naya look: chhota Summary + See details, grouped steps + icons, step tap se task panel, Quick fill (price/minimum %), Services click wapas list (details `HANDOFF.md` 0000). Baqi: task icon save (DB column, ijazat), Aza ka live test.
- (14 Dec) PR #53 merged: Edit service poora page + Add steps / Difficulty panels + phone (details `HANDOFF.md` section 000). Aza ka live test baqi. Agla: quote round (design board pehle).
- (12 Dec) Task/branch: `claude/services-redesign-*` — Services/Costs/Test order redesign (board: "Artsome Services redesign board" artifact, Aza ne approve kiya).
- Phase 1 ho gaya: DB (online, additive) `20261212100000_profit_settings.sql` (target profit %, lowest profit %, revision % studio-wide + `save_profit_settings`); Services list = Price | Minimum (USD chhota field ke andar) | Cost | Profit chip + min % | Package; strip mein Target profit + Revisions; PKR/USD toggle hat gaya; panel: summary (revisions line + sample order), Price + profit under boxes, "For 35% profit" suggestion, USD ek line + Change, add-ons UI hidden (data waisa hi); Costs page simple; Test order mein "Artists on it" (1/2/3); remove X = 28px circle on hover (44px tap) + Undo.
- Phase 2 ho gaya (12 Dec, PR #45): DB online (Aza ki ijazat se, additive) `20261212110000_task_library.sql` — `service_tasks` (21 tasks purane steps se seed), `service_work_steps.task_id`, `save_task`/`delete_task`, `save_service` wrapper (steps library se bharta hai; purani `save_service_core`). Services page par **Services | Tasks** toggle; Tasks tab (Name, Part, Counts, hours 10 s ke liye, Used in, ⋯ menu, right sheet, delete tab block jab service use kare); panel mein steps library se read-only (name, Part tag, hours), "Add step from Tasks" / "Add setup step" inline picker; phone par swipe-to-remove (soft red block, 12 px gap, circle-X + Remove); Roman Urdu check; `scripts/ui-check/shot-tasks.mjs`.
- Note: purani build `save_service` se steps save kare to `task_id` links hat jate hain (naya UI unlinked step ko seedha dikha deta hai). Typos data mein (Storybaord, "Shading Frmae by Frame", "Character Illustraition") Tasks tab se Aza khud theek kare.
- Difficulty settings ho gayi (12 Dec, DB online Aza ki ijazat se, additive `20261212120000_difficulty.sql`): studio numbers `difficulty_medium_x` 1.3 / `difficulty_hard_x` 1.7 (Services strip mein Edit), `service_difficulty_examples` (panel mein Difficulty section + Edit examples), `save_difficulty_settings`, `save_difficulty_examples`. Quotes abhi use nahi karte.
- Baqi (quote round): Salesperson quote mein extra steps (price rule Aza se confirm: hours x studio hour / (1 - target profit)?), Test order ke add-ons tab badlenge jab extra-steps ka price rule tay ho.
- (13 Dec, baad) PR #47/#48/#50 merged (pricing card + sheet, order-price list, Set all to target moves fee, Update USD fills USD fee); DB `profit_settings_where` + `save_order_fees` online. Aza ka live test baqi (Edit save, Sab target par, Update USD). Profit = price ka hissa (faisla). Details `HANDOFF.md` section 00.
- (13 Dec) Services fixes PR #46 merged; Aza ka live test + feedback baqi. Agla: quote round ya 6b-3 test (Aza se poocho).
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
- Agla qadam: Aza ka Services live-test feedback; phir **quote round** — per-order price + add-ons quote ki default price mein judein, salesperson ko cost/minimum na dikhe, purane quotes/invoices na badlein.
- Open sawal: none

## Ho chuka (mukhtasar)
- Chat + brief + quote + approval + client quote + order/advance/invoice; Studio settings (Services, Shifts, Costs, Payments, Access); Kharcha; Service Work Steps v2; ab per-order prices, add-ons, revision buffer aur productive-hour rate.
- Tooling: `npm run check`, `npm run shot` (`SHOT_LANG=ur`, `SHOT_DARK=1`, `SHOT_TAG`), online DB SQL ka tareeqa `HANDOFF.md` mein.

## Baqi kaam
- Plan 1–6 upar (6b-3 online test se shuru) + quote round (upar "Agla qadam").
- `every_n` column DB mein bachi hui hai (purana build) — cleanup baad mein.
- `npm run db:test` sirf Docker/Postgres wale PC par (is PC par nahi).

- [x] Quote: Difficulty per Part + Extra steps (DB online 20261212130000, quote panel line editor). Screenshot of the quote panel not taken yet.

- [x] 13 Dec: Services fixes (branch `claude/services-fixes-1213`): strip 1 line + Edit pencil + "Update USD prices"; "Order fee Rs X (once)" line; profit pills (min = grey); Cost/Profit closer; Tasks tab (Add task right, search, Used in links, delete helper Keep / Replace with / Remove from them); panel Roman Urdu name dropdown; one "Add step" picker (search + part chips + thin scroll). Migration `20261213100000_task_replace_delete.sql` online lag gaya (13 Dec, Aza ki ijazat se, additive, online name `task_replace_delete`).
- [x] 13 Dec (branch `claude/services-pricing-card`, PR): Services page: Pricing settings card + Edit sheet (save bug: float check on Medium/Hard hata diya, har field ka apna error, saves ek ek karke), list ab "10 sec order"/"1 item order" ki Price/Minimum/Cost/Profit dikhati hai (`src/lib/order-price.ts`; DB nahi badla), "?" help top right, "Set all to target" preview dialog (sirf boxes bharta hai, Save se keep). DB online: koi change nahi. Aza live test karega.
