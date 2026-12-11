# STATUS — roz ka haal (70 lines se kam)

<!-- progress:auto -->
**Progress:** Task 5/6 (83%) · Plan 0/6 (0%)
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
- Task/branch: Service Steps UI polish + Playwright setup (`main`)
- Aakhri commit: `2b06a0a feat: work steps table headers, no manual hours when steps exist, Playwright screenshot flow`
- Ho chuka: work steps field ke upar titles (Step | Hours | Applies to), `every N` wala input, steps hone par manual "per item hours" box hata diya + niche total line, mobile par step name apni line par; Playwright + Chromium repo mein install, `npm run shot` se screenshots
- Chal raha: Kuch nahi — screenshots se desktop + phone check ho chuka (`docs/ui-shots/`)
- Qadam (3–6 chhote steps; % isi se):
  - [x] Work steps ke upar column titles + grid alignment
  - [x] Steps hone par manual hours field hata kar total dikhana (EN + Roman Urdu)
  - [x] Mobile layout (name alag line, hours/per/delete niche)
  - [x] Playwright install + `scripts/ui-check/shot.mjs` + screenshots se check
  - [x] `npm run check` pass
  - [ ] Owner asal accounts se online test (plan item 1: `6b-3`)
- Agla qadam: `6b-3` ka asal accounts se online test (owner login kare; phir plan item 2: "Send to sales" + brief reference images)
- Open sawal: none

## Ho chuka (mukhtasar)
- Chat + brief + quote + approval + client quote + order/advance/invoice; Studio settings (Services, Shifts, Costs, Payments, Access); Kharcha + team Rs/hr; Service Work Steps (DB online + logic + UI, screenshots se check).
- Tooling: `npm run check` pass, `npm run shot` (Playwright + nakli Supabase), online DB SQL chlane ka tareeqa `HANDOFF.md` mein.

## Baqi kaam
- Plan 1–6 upar (6b-3 online test se shuru).
- `npm run db:test` sirf Docker/Postgres wale PC par (is PC par nahi).
