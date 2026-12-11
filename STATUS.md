# STATUS — roz ka haal (70 lines se kam)

<!-- progress:auto -->
**Progress:** Task 6/7 (86%) · Plan 0/6 (0%)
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
- Task/branch: Work steps v2 — owner feedback par (`main`)
- Aakhri commit: `7e5e18b feat: simpler service panel - one hours summary, prices per unit, folded extras, single loss warning`
- Ho chuka: steps sirf 2 qism (`Har {unit}` / `Pura order`), manual "ghante" box hata, per-order ghante quote ke `work_hours` + delivery date + kharche mein, `per minute` sirf purani service ke liye, DB migration online lagi (9 services ka default step `Kaam`)
- **Owner feedback round 2 (11 Dec, `7e5e18b`):** "Misal" box hata diya (49 vs 13 ghante ka confusion), `+ Work step add karein` last step ke neeche, Prices ab **"Prices (per second)" + hint** ke saath, per-order ki alag cost line, **ek hi loss warning**, Package discount + File types + Visibility ek toggle ke andar (panel aadha lamba). Misal-box wala code (`exampleCalc`) bhi hata diya.
- Chal raha: Kuch nahi
- Qadam (3–6 chhote steps; % isi se):
  - [x] DB migration: `fixed_order_hours`, per sirf unit/order, save_service + price_quote (rolled-back test pass, phir online apply)
  - [x] `service-form.ts` logic + tests (91 pass)
  - [x] Panel UI + i18n (EN + Roman Urdu)
  - [x] Owner feedback round 2: panel simple (summary, prices, toggle, ek warning)
  - [x] Playwright screenshots: desktop/phone, light/dark, EN/UR (`docs/ui-shots/`)
  - [x] `npm run check` pass
  - [ ] Owner 6b-3 online test (naye steps UI ke saath)
- Agla qadam: 6b-3 ka asal accounts se online test — pehle Settings → Services mein koi service kholein (steps + prices), phir lead → chat → brief → quote → approve → client accept → order → advance → "Mil gaya" → project start
- Open sawal: none

## Ho chuka (mukhtasar)
- Chat + brief + quote + approval + client quote + order/advance/invoice; Studio settings (Services, Shifts, Costs, Payments, Access); Kharcha + team Rs/hr; Service Work Steps v2 (DB online).
- Tooling: `npm run check` pass, `npm run shot` (Playwright + nakli Supabase; `SHOT_LANG=ur`, `SHOT_DARK=1`, `SHOT_TAG`), online DB SQL ka tareeqa `HANDOFF.md` mein.

## Baqi kaam
- Plan 1–6 upar (6b-3 online test se shuru).
- `every_n` column DB mein bachi hui hai (purana live build ke liye) — naya build deploy hone ke baad ek chhoti cleanup migration se hata sakte hain.
- `npm run db:test` sirf Docker/Postgres wale PC par (is PC par nahi).
