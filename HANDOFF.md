# Handoff — Artsome Creations

> Last session: 14-15 Dec 2026 (Edit service naya look, icons, Services toolbar, set target switches; PRs #54-#59 merged) · pehle: 14 Dec (Edit service redesign, PR #53, 5 screens) · pehle: 13 Dec 2026 (Pricing settings card, order-price list, Set all to target; PRs #47, #48, #50 merged) · pehle: 12 Dec (PR #45) · branch `main` · working tree clean, sab push ho chuka.


## 000000000. 18 Dec — Quote add-ons (PR "Quote add-on price")
Aza ke faisle: (1) add-on ki price **add-on ki apni** (hours formula nahi); (2) add-on service mein pehle se bharna NAHI, studio-wide; (3) ek add-on (jaise "Extra character") kai steps (rough, inking, coloring, shading) par mushtamil hota hai, naye Salesperson ko steps nahi pata, is liye wo sirf add-on chune aur "Includes: ..." line dekhe.
**Design:** Studio settings > Services > naya tab **Add-ons** (Services | Tasks | Add-ons, Owner): add-on = naam (+ Roman Urdu), shamil steps (Tasks mein se chips), ek price + minimum (PKR likhte hain, USD khud abroad % se). Quote line editor mein "Add-ons" (- / + miqdar, "USD 22.00 each", "Includes: Rough animation, Inking, Coloring"); line row mein "2 x Extra character". Service panel par koi add-on card NAHI (purana `service_addons` table/Test order ab bhi hai, quote nahi use karta).
**DB:** migration `20261218100000_quote_addon_price.sql` (**online lagana Aza ki "haan" par**): table `studio_addons` (Owner/Admin read only, minimum us mein), `save_studio_addon` / `delete_studio_addon` (Owner), `quote_addons()` (Salesperson: naam, price, step ke NAAM, kabhi minimum nahi). `price_quote`: line `extras` mein `{addon_id, qty}` = qty x price/minimum, quote ki currency mein (price na ho to `addon_no_price`); kaam ke ghante = shamil steps (per-second step line ki miqdar se gunta). Purane `{task_id}` extras waise hi hours se priced. Add-on line ke unit price mein judta hai (minimum + discount checks khud ginte hain; kabhi 1-5 cent ka farq jab raqam miqdar se taqseem na ho). Table na ho to Settings page add-ons ke bina chalta hai, quote mein add-ons khali.
**Test/shots:** `15_quote_addons.test.sql` (13/13), fake Supabase `STUDIO_ADDONS`, `shot-addons.mjs` (MODE=edit Add-ons tab + sheet; default quote editor), shots /mnt/project-files/design/addon-price/. `npm run db:test`: purane tests 01, 11, 13, 14 aur ek working-hours check pehle se fail (is PR se nahi), 06/07 pass. 6b-3 test steps: /mnt/project-files/plan/6b-3-test-steps.md.
**Baqi:** client ke quote screen par add-ons alag line mein nahi dikhte (unit price mein judte hain).

## 00000000. 17 Dec — Users tab login status (PR "Users login status")
All users mein naya **Login** column (`login-status.tsx`): hara dot "Logged in" + aakhri login date, orange dot "Invite pending" + "Invited <date>" (`last_sign_in_at` null). Naya chip "Invite pending" (sirf active accounts; band account Off mein). Side sheet mein bhi wahi status. DB change nahi (`last_sign_in_at` pehle se aata hai). Board: /mnt/project-files/design/users-login-status-board.html. Shots: `shot-users-lists.mjs`.
**BACKLOG (abhi code nahi, Aza ki baat):** naya user phone, address, city khud bharega (New user form mein ye fields nahi). Jab wo sab bhar de to company ko yaqeen ho ke banda verify hai, KYC/identity verification jaisi (baad mein shayad add hogi). Tay karna baqi: kaun si fields, kaunsa verified status/badge.

## 0000000. 16 Dec — Users page "New user" (PR "New user button")
Owner/Admin Users page par "New user" dabaye: naam, email, roles (kai) -> sheet `new-user-panel.tsx`. Server route `src/app/api/users/invite/route.ts`: pehle `admin_list_users` se check (sirf active Owner/Admin), phir Supabase admin se account (email confirmed, bina password), phir purana `admin_set_user_roles` (Owner role / last-Owner rules wahi), phir `/auth/v1/recover` se "password chuno" email (Forgot password wala link). **Koi DB migration nahi.** Zaroori: Cloudflare secret `SUPABASE_SERVICE_ROLE_KEY` (Workers > artsome-creations > Settings > Variables and Secrets > Add > Secret). Bina is ke form "not set up" error deta hai. Shots: `scripts/ui-check/shot-new-user.mjs`. Test: `src/lib/invite.test.ts`. Baqi: email ka lafz abhi "reset password" wala hai (Supabase template alag "invite" lafz ke liye Aza dashboard mein badal sakti hai).

---

## START HERE — 15-16 Dec ka summary (PR #54 se #63, sab merged)
Aza ke live test ke baad: Edit service compact Summary + See details, grouped steps + icons, step tap = task panel (`TaskSheet`), Quick fill Price % / Minimum %, Services menu click = list, task icons (online DB `service_tasks.icon`), Services tab par search + chips, Tasks tab par icons, `delete_task` fix (online), hover `InfoTip`, "Set all to target" mein prices / minimums ke alag switches. Details neeche sections 000000000 se 0000 tak.
**Agla (Aza ka order):** 1) uska live test aur feedback (PR 59 ka asar deploy ke baad dekhna). 2) **Quote round**: per-order price + add-ons quote mein, salesperson ko cost/minimum na dikhe, purane quotes na badlein; add-on price rule (service ka apna add-on price recommended) Aza se tay karwao. 3) Phone design screen 5 (agar baqi). 4) Typos "Frmae"/"Aimation" Aza khud Tasks tab se theek karegi. 5) Mockup images Aza bhejegi (pehle link nahi khulta tha).
**Aza ke rules:** Roman Urdu mein chhote jawab; PEHLE poora page design (asli app ke screenshot jaisa, HTML mock-up nahi chalta; ya asli code ka screenshot), uske "haan" par code; merge sirf "merge kardo/han krdo" par; online DB badalne se pehle decision card; har screen text Roman Urdu toggle mein bhi fit ho; hours sirf Tasks tab mein.
Screenshots: `scripts/ui-check/shot-edit-service-v2.mjs`, `shot-lists.mjs` (next dev ko `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fake-key` ke saath, `fake-supabase.mjs` chalao).

## 0000000000000000. 16 Dec (baad) - Users + Projects list same look (PR "Users and lists toolbar")
Users page ab shared `ListToolbar` (search icon ke saath, chips dark/halke with counts, counts search ke saath badalte hain; `users.filters` label). Messages/Projects side pane: search mein icon, chips ab Services jaise (inset, selected dark, min-h-9). Screenshots `scripts/ui-check/shot-users-lists.mjs` (`SHOT_SCENE=client_sent` se Projects ki list dikhti hai). Baqi audit PR: shared (page title, width, empty state ek style, hard-coded amber `#d89a00` tokens mein).
## 000000000000000. 16 Dec (baad) — Leads toolbar + Team/Client filter (PR "Lead filter and toolbar")
Aza ka rule: **har page ka toolbar ek jaisa: search left, chips beech mein, buttons right** (Services/Tasks jaisa). Naya shared `src/components/shell/list-toolbar.tsx` (`ListToolbar`: search, chips, right buttons) — Services (`rates-tab`) aur Leads dono isi se. Services jaisa: view switch (Cards|List) apni row mein top-left, neeche toolbar (search left, chips All / Team added / Client came with counts, New lead right). Har lead par tag "Team added" / "Client came" (`originOf`: source 'manual' = team). Phone par search poori chaurai. DB change nahi. Shots `scripts/ui-check/shot-leads-toolbar.mjs`.
Payments (`payments-page.tsx`) aur Tasks tab bhi ab `ListToolbar` se (Aza ke "haan" par). Naya list page isi se banao.
**Baqi:** baaqi pages naye banen to is pattern se.
## 000000000000000. 16 Dec (baad) - Settings tabs same look (PR "Settings tabs toolbar")
Audit (Aza ne poori app ka structure/theme poochha): Shifts, Costs, Payments, Access ab Services/Tasks jaise: lamba intro text ab "?" `InfoTip` mein (`t.common.aboutPage`), "Add" button right par (Shifts/Payments: primary top row; Costs: har section header ke right par ghost), neeche wale ghost Add hat gaye. Screenshots `scripts/ui-check/shot-settings-tabs.mjs`. Baqi audit PRs: Users + Messages/Projects (search/chips), shared (chip style, title, width, empty state, hard-coded amber). Prompt: /mnt/project-files/prompts/same-look-and-structure-prompt-v2.md (toggle alag row = Aza ka faisla).
## 00000000000000. 16 Dec — New lead form + lead source (6b-4, PR "New lead form")
Leads page par "New lead" button (search ke saath), right panel (`leads/new-lead-panel.tsx`, drawer jaisa): Naam, Email, Phone (ek zaroori), Lead source chips (Direct client, LinkedIn, Reddit, Email, Other platform), optional note. Lead list/drawer mein source dikhta hai (`lead_source` ho to wahi, warna purana `source` naam). **DB online lag chuki (Aza ki ijazat, 16 Dec, name `new_lead_source`, file `20261216150000_new_lead_source.sql`):** `leads.lead_source`, `leads.lead_note`, `leads.source` mein 'manual', `create_manual_lead` (Salesperson apne naam, Sale Lead auto-assign). pgTAP test abhi nahi likha. Screenshots `scripts/ui-check/shot-new-lead.mjs`.
**Baqi:** haath se bani lead ka `client_id` khali hai, "Open chat" us par kaam ka nahi (invite link wala hissa 6b-4 mein baqi); Sale Lead ke liye source report (6b-6).
## 0000000000000. 16 Dec — Owner PM badle / khud lead kare (PR "Owner can change PM")
Auto-assign pehle se DB mein hai (PMs mein sab se kam running, `start_project`). Naya: migration `20261216100000_owner_can_change_pm.sql` (`assign_pm` ab chalte project par PM badal sakta hai ya Owner khud le; `projects_needing_pm` mein `me` + `running`). **Online tab lagana jab Aza card par "haan" kahe** (is PR mein file hai, online status HANDOFF/STATUS mein check karo). UI: `owner-lead.tsx` Quote tab (accepted order) mein Owner ko "Project lead" + "Change lead" list. Owner jab chahe tab hi (koi setting nahi). Notifications Task 8 ke baad; abhi "nobody leads" sirf is panel mein dikhta hai. DB test 07 mein 5 naye checks.
## 000000000000. 16 Dec (baad) — Quote round: live refresh (PR "Quote round live refresh")
Code walk (client quote, accept, advance, Accountant, Salesperson panel): sab chalta tha lekin **live nahi tha**. Fix: `lead-chat.tsx` ab har nayi system line (quote sent/accepted, advance sent/received/rejected, project started) par `liveTick` barhata hai (aur window focus par) -> Client ka `useClientQuote` + `useOrder` dobara load, Salesperson ka Quote tab (`QuotePanel`, `StaffOrder`) `refreshKey` se dobara load. Pehle naya quote aane par client ke chat mein "Quote 2 replaced by Quote 1" dikhta tha aur Order tab purana status. `StaffOrder` ab order ki apni currency (`cash(..., order.currency)`) dikhata hai, lead ki nahi (PKR order USD lead par galat dikhta). Fake scene `staff_order_pkr`. DB change nahi.
**Baqi:** (1) Owner ke liye PM chunne ki screen nahi (`projects_needing_pm`/`assign_pm` DB mein hain, UI nahi; zaroorat jab 0 ya 2+ PM hon). (2) Purane DB tests fail: 08 (`save_work_hours` hat gaya), 11 (BOM), 13 (error text), 14 (duplicate role); 07 orders pass. pgtap `apt install postgresql-16-pgtap`. (3) Add-on price rule Aza ne tay nahi kiya, code waisa hi.
## 00000000000. 16 Dec — Update USD prices panel (PR "USD update panel")
"Update USD prices" ab right side panel kholta hai (`usd-update-panel.tsx`): har stale service ka Price/Minimum $ purana → naya, har line par Update, neeche "Update all". Sirf list ke boxes bharta hai (fillUsd(only keys)); Save list bar se. DB change nahi.
## 0000000000. 16 Dec — Minimum % edit + refresh Services par wapas (PR "Min % and refresh")
- Pricing settings Edit sheet mein ab **Minimum profit %** (Target ke baraber, 0 se target tak). Card mein bhi chip. DB change nahi (`save_profit_settings` pehle se `lowest` leta tha).
- **Root cause (refresh bug):** bare `router.refresh()` Suspense fallback dikha deta tha, `SettingsPage` remount hota aur `view` state "services" par reset. Fix: sab settings files mein `startTransition(() => router.refresh())`; plus Services/Tasks choice `sessionStorage` (`artsome.settings.view`) mein yaad.
## 000000000. 15 Dec — Set all to target: prices / minimums alag toggles (PR "Set target toggles")
Ek button ("Set all to target"), preview dialog mein ab do alag switches: "Set prices to {target}%" (default on) aur "Set minimums to {lowest}%" (default off), plus "Only raise" (sirf price ke saath). Minimum akela bhi set ho sakta hai (price nahi badalti). `planTarget` mein `setPrice` option, `TargetChange.min`. Percent Pricing settings se. Minimum hamesha exact lowest par (kam bhi karta hai), kabhi price se oopar nahi.
## 00000000. 15 Dec — hover tips + Summary gap (PR "Info tips")
- Naya `src/components/info-tip.tsx` (hover/focus/tap floating "?" card, list ko neeche nahi dhakelta). Tasks tab ka "?" ab isi se; Edit service Summary ke "Our cost" par bhi info icon (hours × studio hour, revisions samet).
- Summary sticky ka upar ka gap kam (`lg:-top-6`, scroll area ka 32px padding).
- **Pending (Aza se pucha):** Pricing card mein "Set all to target" ke saath alag "minimums ko lowest profit par" button.

## 0000000. 14 Dec (raat 3) — Task delete fix (online DB, Aza ki ijazat)
"Kaam · 4 h/item" delete nahi hota tha: uska ek step purani deleted service `other` ("Something else", deleted_at set) mein tha; app wo service nahi dikhati (UI "—"), par `delete_task` step ginta tha. Fix: `delete_task` deleted services ke steps saaf karke phir check karta hai (migration `20261214180000_delete_task_ignores_deleted_services.sql`, online lag chuki). Task khud Aza delete karegi.

## 000000. 14 Dec (raat 2) — Services toolbar + Tasks icons (PR, merge Aza ke "haan" par)
Services tab: Tasks jaisa toolbar (search, chips All / Per second / Per item / Per minute / Hidden jo maujood hon, counts search ke saath badalte hain, Test order + Add service right par) Pricing card ke neeche, list ke upar (`rates-tab.tsx`). Tasks tab: har row mein naam se pehle icon. Screenshot: `scripts/ui-check/shot-lists.mjs`. Aza ki baat: design asli app ke screenshot se milao (HTML mock-up app se alag lagta hai) — ab asli code ke screenshot dikhao.

## 00000. 14 Dec (raat) — Task icon save (PR "Task icons")
`service_tasks.icon` (nullable, key from `src/lib/task-icons.ts`) **online lag chuka** (migration `task_icon`, Aza ki ijazat, file `20261214140000_task_icon.sql`); `save_task` ab `icon` leta hai. Task panel mein icon grid; step par chuna hua icon, warna naam/Part se default.

## 0000. 14 Dec (baad) — Edit service naya look (PR "Edit service modern look")

Aza ke live test ke baad (uski sketch + "modern look" idea, board `design/edit-service-modern-board.html`):
- **Summary chhota:** order ka bada total + profit %, cost vs profit bar, Our cost / Profit, "Lowest we accept", ek status line (ab asli profit; purana "15%+" hata). **See details** neeche khulta hai (box lamba hota hai), table: Hours / Our cost / Price / Minimum / profit at price / at minimum, har column ke liye (1 unit, Setup, sample order).
- **Work steps:** "Once per order" aur "Every second/item/minute" groups, har step par icon, step par tap = task ka right panel (`TaskSheet`, ab `usedIn` warning "Used in N services"). Save par step form mein foran update; baqi page ke badlav bache rehte hain.
- **Icons:** `src/lib/task-icons.ts` = work wali icon library (lucide se chuni hui); icon task ke naam/Part se default. Naya icon: import + `TASK_ICONS` mein ek line. **Baqi:** har task ka chuna hua icon save karna = online DB column `service_tasks.icon` (Aza ki ijazat chahiye) + task panel mein picker.
- **Quick fill:** Price % aur Minimum % do box; rounding Rs 100 se Rs 10 (30% par 30%). Sirf Quick fill par; Set all to target waise.
- **Sidebar "Services" click** service edit se list par wapas (`settings:services-home` event, `settings-nav.tsx`).
- Screenshots: `scripts/ui-check/shot-edit-service-v2.mjs` (next dev ko `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fake-key` ke saath chalana).

## 000. 14 Dec — PR #53 Edit service redesign (merged)

Aza ki likhi spec (5 screens, har screen ke baad review) se bana. Data model, calculations, API calls wahi; sirf UI.
- **Edit/Add service ab poora page** (`settings/service-panel.tsx`, naam wahi `ServicePanel`). Services list `rates-tab` mein mounted rehti hai (`hidden`), `settings-page` editing par heading + Services|Tasks toggle chhupata hai (`onEditing`), width `max-w-6xl`.
- Cards: Basics (Sold toggle header mein; phone par poori width), Work steps · N ("+ Add step" header mein, list `max-h-[26rem]` scroll), Price (Quick fill: price = typed %, minimum = studio lowest profit 15%; har cell PKR box + USD grey + profit pill hara/laal studio minimum se), folded rows: Difficulty (chip "No examples yet") aur Package/file types/visibility. Right par sticky Summary (One unit, Every order, 10 unit order, checks, Unsaved changes, Cancel/Save). Phone: neeche sticky bar (kharcha + Save).
- **No order fee:** Setup row chhupti hai, dashed "+ Add order fee"; setup steps na hon to "Remove fee". Labels Sold ke saath (`rates.panel.page.*` i18n).
- **Add steps panel** (`add-steps-panel.tsx`, 520px right / phone bottom sheet): search, Part chips + counts, multi-select, "Added" aur doosri qism band, "+ Create new task" (`TaskSheet` ab exported, `onSaved(task)` deta hai).
- **Difficulty panel** (`difficulty-panel.tsx`): ek misaal per level, `overall` Part mein; purani Character/Background misaal khali box bharti hai. Saved service par foran `save_difficulty_examples`.
- CSS: `.sheet.sheet-wide` (520px; phone par bottom sheet 700px). Screenshot script: `scripts/ui-check/shot-edit-service.mjs` (SHOT_SERVICE, SHOT_LANG, SHOT_DARK, SHOT_W/H; shots `/tmp/edit-shots`).
- **Aza ka live test baqi.** Typos "Frmae"/"Aimation" online Tasks data mein hain, Aza khud Tasks tab se theek karega.
- Aza ka mockup artifact link (Gr8T5…) Claude se nahi khulta; images bhejne ko kaha.

**Agla:** Aza ka live feedback, phir **quote round** (per-order price + add-ons quote mein, salesperson ko cost/minimum na dikhe, purane quotes na badlein). Add-ons ka price rule abhi Aza se tay nahi (card poocha tha: service ka apna add-on price recommended). Pehle design board (EN/Roman Urdu), code "haan" ke baad.

## 00. 13 Dec (baad ka session) — PR #47, #48, #50 (sab merged)

- **PR 47:** "Pricing settings" card (Studio hour, Exchange rate, Target profit; Abroad/Revisions/Medium/Hard chips) + Edit right sheet. Services list ab **ek standard order** dikhati hai (10 sec / 1 item): header "Price", Minimum, Cost, Profit sab order fee samet. "?" icon table ke top right. "Set all to target" = preview dialog (plain), sirf list ke boxes bharta hai, Save se rakhta hai. Code: `src/lib/order-price.ts`, `settings/pricing-settings.tsx`, `set-target-dialog.tsx`, `rates-tab.tsx`.
- **PR 48 (Edit sheet save bug):** asal wajah `save_profit_settings` mein `UPDATE` bina WHERE (API role refuse karta). Fix migration `20261213100000_profit_settings_where.sql`, **online lag chuki** (name `profit_settings_where`, Aza ki ijazat). "Only raise" ka hint text bhi.
- **PR 50 ("Sab target par" + USD):** price kam hone par per-unit price aur order fee (Setup) **same share** se kam hote hain (Rigged ab target tak aata hai); barhane par fee same. "Update USD prices" ab USD order fee (price+min) bhi PKR se bharta hai. Migration `20261213140000_save_order_fees.sql` — function `save_order_fees(p jsonb)` **online lag chuka** (Aza ki ijazat; owner only, anon band). PR 49 isi se replace (closed).
- **Faisla (Aza):** profit = **price ka hissa** (`(price−cost)/price`), cost ke upar % nahi. Rigged: cost Rs 18,392; 30% par price 26,300.
- **Aza ka live test baqi:** (1) Edit sheet se Save, (2) "Sab target par" (Rigged neeche aaye, fee bhi kam ho), (3) "Update USD prices" (Rigged USD $240 vs $245 wala farq — ab fee bhi bhari jaati hai; USD fee pehle haath se $180 thi), phir Save. Online data par abhi koi bulk change nahi hua.
- Chhota baqi: order price fee se kam type karein to generic error "Use a number like 12 or 12.50".

## 0. Is session (13 Dec) mein kya hua — PR #46 (merged)

Aza ke Services page feedback par design board dikha kar (3 round) phir code:
- **Strip:** ek line, Edit chhota pencil link (strip ke bahar, hamesha dikhta), **"Update USD prices"** button (strip mein, Abroad % ke saath; purani USD ho to peela + count). Rs|$ switch **nahi** (Aza ne mana kiya). Intro ab "?" ke peeche.
- **List:** "per second" + alag line `Order fee Rs X (once)` (pehle "per second + Rs X per order" confusing tha). Profit dono pills: price wala hara/peela/laal, **min wala hamesha grey** (laal nahi). Cost + Profit qareeb.
- **Tasks tab:** Add task right par, search, "?" help, "Used in" par tap se services ke link (jump to Services + panel khulta hai: `openKey` in `settings-page.tsx`). Delete helper: Keep / Replace with… (same basis ka task) / Remove from them and delete (soft red).
- **Service panel:** Roman Urdu naam optional dropdown (khuli hoti hai agar naam bhara ho); **ek "Add step" picker** (search + Part chips + `.thin-scroll` patli scrollbar; setup/order steps "once" tag ke saath usi mein). "One-off setup step" nahi banaya (setup steps bhi Tasks se hi aate hain).
- **DB (online, Aza ki ijazat se, additive):** `delete_task_in_use(p_id, p_with)` — repo file `supabase/migrations/20261213100000_task_replace_delete.sql`, online name `task_replace_delete`. Owner only; p_with null = services se hata kar delete.
- Check: `npm run check` pass (106 tests, 13 purani lint warnings). EN + Roman Urdu screenshots dekhe. `scripts/ui-check/shot-fixes.mjs` naya.
- **Aza ne abhi tak live test nahi kiya** — us ka feedback aa sakta hai (Services/Tasks/panel). Typos Tasks data mein Aza khud theek karega.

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
- Cloud session mein Playwright ka chromium download nahi hota: `SHOT_CHROMIUM=/usr/bin/google-chrome` use karo. `scripts/ui-check/shot-fixes.mjs` (Services/Tasks/panel/picker/delete dialog).
- Online migration ke naam/version Supabase MCP khud banata hai (repo file timestamp se alag), schema same.
- Aza ki preferences: chhote Roman Urdu jawab, design pehle dikhao (board/artifact) phir code, har naya label Roman Urdu mein bhi check, hours sirf Tasks tab mein.

---

**Next agent: pehle Aza se poocho (a) Services live test ka feedback, (b) quote round (per-order price + add-ons quote mein, price rule confirm: hours x studio hour / (1 - target profit)?), (c) 6b-3 online test (owner ke accounts chahiye). Design pehle dikhao, online DB change pehle poochho.**
