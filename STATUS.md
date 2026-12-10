# STATUS — roz ka haal (70 lines se kam)

<!-- progress:auto -->
**Progress:** Task 4/6 (67%) · Plan 0/6 (0%)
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
- Aakhri commit: `fix: remove UTF-16 lucide type shim so npm run check passes`
- Ho chuka: `service_work_steps` migration + pgTAP test, `service-form.ts` calculation/tests, `ServicePanel` UI + EN/UR translations, `npm run check` pass
- Chal raha: Online verification (db:test + online migration) — is Windows PC par Docker/Postgres/pgTAP aur online DB credentials nahi
- Qadam (3–6 chhote steps; % isi se):
  - [x] Service work steps DB migration + pgTAP test
  - [x] Service work steps logic + unit tests
  - [x] ServicePanel UI + EN/Roman Urdu translations
  - [x] `npm run check` pass (lint 13 warnings, typecheck, tests, build)
  - [ ] `npm run db:test` (Docker/Postgres chahiye — is PC par nahi)
  - [ ] Online migration `20261210100000_service_work_steps.sql` + `6b-3` online test
- Agla qadam: Owner online DB password/CLI link de (ya Docker wala PC) → `supabase db push` + pgTAP test, phir `6b-3` ka asal accounts se online test
- Open sawal: online DB credentials sirf local `.env.local` (127.0.0.1:54321) mein hain; remote project link nahi

## Ho chuka (mukhtasar)
- ...

## Baqi kaam
- ...
