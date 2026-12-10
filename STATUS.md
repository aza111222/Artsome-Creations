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
- Task/branch: Service Steps (`main`)
- Aakhri commit: `fix: service work steps function alias ambiguity + online migration applied`
- Ho chuka: `service_work_steps` migration + pgTAP test, `service-form.ts` calculation/tests, `ServicePanel` UI + EN/UR translations, `npm run check` pass, online migration laga, online rolled-back smoke pass
- Chal raha: Kuch nahi — Service Steps complete; agla plan item `6b-3`
- Qadam (3–6 chhote steps; % isi se):
  - [x] Service work steps DB migration + pgTAP test
  - [x] Service work steps logic + unit tests
  - [x] ServicePanel UI + EN/Roman Urdu translations
  - [x] `npm run check` pass (lint 13 warnings, typecheck, tests, build)
  - [x] Online migration applied + rolled-back smoke (save, validation, RLS, manual-hours fallback)
  - [ ] `npm run db:test` Docker wale PC par (is PC par Docker/Postgres/pgTAP nahi)
- Agla qadam: `6b-3` ka asal accounts se online test (owner login kare; phir plan item 2: "Send to sales" + brief reference images)
- Open sawal: none (online DB credentials `.env.local` ke `SUPABASE_DB_PASSWORD` mein access token hain, DB password nahi — migration Management API se lagi)

## Ho chuka (mukhtasar)
- ...

## Baqi kaam
- ...
