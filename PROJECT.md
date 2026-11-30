# Artsome Creations: Project handoff

> Naya AI: pehle ye file parho, phir `ArtsomeCreations-Codex-Prompt.md` aur sirf woh files jo current task ko chahiye.

Aakhri update: 30 Nov 2026

## Maqsad
2D animation, illustration aur character design studio ki landing page + work management system.
Roles: Client, Salesperson, Sale Lead, PM, Artist, Accountant, HR, Admin, Owner.

## Stack
Next.js, TypeScript, Tailwind, shadcn/ui, Supabase (Auth, Postgres, RLS, Storage, Realtime), Motion (app), GSAP (sirf landing). Hosting: pehle local, baad mein Cloudflare Workers. Domain abhi nahi.

## Files
| Path | Kya hai |
|---|---|
| `ArtsomeCreations-Codex-Prompt.md` | Requirements ka final source |
| `docs/requirements.md` | Usi ki copy |
| `docs/superpowers/plans/2026-11-28-framecraft.md` | 5 phase ka plan |
| `docs/pages.md`, `docs/database-schema.md`, `docs/role-permissions.md` | Pages, schema, permissions (proposed) |
| `docs/local-setup-and-hosting.md` | Windows setup aur free limits |
| `src/`, `public/` | App ka code |
| `docs/design/` | Design preview ka source (Claude Design canvas: https://claude.ai/artifact/359cJrNWT925HLBLgyLE2v ). Logo `/_blob/` links sirf canvas par chalte hain; asal files `references/` mein |
| `references/` | Logo, logo animation, sidebar/chat structure reference |
| `Dashboards and pages/` | Purane Stitch designs. Sirf reference, follow karna lazmi nahi |
| `.agents/skills/` | Project skills (`framecraft` mein project rules; kaun kab: `AGENTS.md`) |

"FrameCraft" purana/internal naam hai. UI mein hamesha "Artsome Creations".

## Halat (repo check, 30 Nov)
**Complete:** requirements, plan, pages list, schema draft, permissions draft, setup guide, logo files, skills.
**Design:** pehli 4 screens ka preview approved.
**Bana hua (1A ka pehla hissa, branch `claude/app-skeleton`):** Next.js app: theme (system/light/dark), fonts, logo, English/Roman Urdu button, sidebar/drawer layout, `/login`, `/dashboard`, `/projects`, `/messages` (khali states). `npm run check` (lint, types, tests, build) pass.
**Adhoora:** login, database, SQL migrations, koi asal data. Login/quote form abhi kuch nahi bhejte (screen par yehi likha hai); app pages bina login khulte hain; role abhi `client` fixed. Right details panel tab banega jab project data hoga. shadcn abhi install nahi (pehle forms/menus ke waqt).
**Toota hua:** koi maloom bug nahi.
**Secrets:** basic pattern scan mein koi key nahi mili.

## Faisle
- Handoff ke baad Salesperson client chat mein rahe, project mein sirf status. Budget, quote, deadline, approvals band.
- Active role ki hi permissions, UI aur database dono par.
- Phase 1 payments manual: client receipt/transaction ID de, Accountant verify kare.
- Phase 1 mein Admin/Owner ki basic user management aur Owner refund approval.
- Reference screenshot se sirf sidebar aur chat page ka structure.
- (30 Nov, app dekh kar) Light mode mein charcoal sidebar. Sidebar/drawer mein sirf bear mark; full logo sirf login par. Icons patle (~1.1px). Dashboard empty-state icon logo orange. Ye preview design se upar hai.
- 30 Nov ke faisle (lead auto assignment, commission 10%/5%, client pass, settings Owner/Admin): requirements ka aakhri "Owner ke baad ke faisle" section.
- Payment/reply reminders: 24 aur 72 ghante; 72 par Sale Lead ko alert.
- Previews 6 mahine; delete se pehle warning aur Owner approval.
- Repeat client usi Salesperson ke paas jo usay laya tha. Woh chahe to kisi aur Salesperson ko de sakta hai: temporary (sirf ek project, masroof ho to) ya permanent.
- Refund: mukammal tasks ke hisab se Sale Lead raqam propose kare, Owner approve kare, Accountant process kare.
- Baqi business rules requirements file mein.

- (30 Nov) Dashboard ki sidebar user chhoti/bari kar sake; pasand yaad rahe. Button header mein title ke baayen (list pages wali jaga). Sidebar ke icons har halat mein ek hi jaga rahen; page badalne par narm animation.

- (30 Nov) Header: language ke liye chhota gol button jo chalu zubaan (EN / UR) dikhaye (bara toggle owner ne reject kiya), icon buttons baghair border. Greeting naam ke saath; abhi namoona naam `src/lib/preview-user.ts` mein, task 4 mein login wale user ka naam lagana hai.

- (1 Dec) Client khud account bana sakta hai (email/Google, email verify zaruri), sirf Client role; lead banti hai. Quote form aur invite bhi rahenge. Staff accounts sirf Owner/Admin. Login page par sign up 4c mein banana hai.

## Open sawal
Abhi koi nahi. Docs ke 9 gaps 30 Nov ko theek ho gaye.

## Tasks (ek waqt mein ek)
1. [x] Open sawal confirm, docs ke gaps theek
2. [x] Owner ne plan approve kiya (pehle 4 screens ka design, phir code)
2b. [x] Design preview owner ne approve kiya (30 Nov). Faisle requirements ke "Design feedback" section mein; build karte waqt `docs/design/` ko reference rakhein
3. [x] Next.js app skeleton: theme, fonts, logo, language toggle, sidebar layout. UI polish branch `claude/ui-polish` owner ne approve kiya (charcoal shade 1; khali projects box mein "New project" button: solid logo orange, 14px text, abhi juda nahi, task 6 mein judega)
4. [ ] Supabase setup, login, roles, role switch, RLS tests (jari)
   - [x] 4a Local Supabase config (`supabase/config.jsonc`, client sign up + email verify); 1 Dec ko owner ke PC par chal gaya (Studio http://localhost:54323)
   - [ ] 4b Profiles, roles, active role per session, audit log aur RLS (`supabase/migrations`, branch `claude/db-roles`). Cloud stand-in Postgres par 38 tests pass; owner ke PC par `npm run db:update` + `npm run db:test` baqi
   - [ ] 4c Login, session, pehla Owner account
   - [ ] 4d Role switch aur user management
5. [ ] Cloudflare Free CPU trial
6. [ ] Lead -> sign up ya invite -> brief -> quote -> advance approval
7. [ ] PM -> Artist -> tasks -> reviews -> help request
8. [ ] Chat, files, notifications
9. [ ] Final payment, delivery, refund, rating
10. [ ] Phase 2 se 5 (plan dekho)

## Kaam ke rules
- Owner se asaan Roman Urdu mein baat, jawab chhote (message limit).
- Sirf zaroori files maango. Andaza nahi, repo check karo.
- Ek task, har working step ke baad commit. Phase ke end par test aur owner approval.
- Plan aur design approved (30 Nov). Har hisse ke baad owner approval.
- Har task mein relevant skill istemal karein (`AGENTS.md`).
- `.env` aur secrets kabhi commit ya chat mein nahi.
- Session ke end par ye file update karo (halat, faisle, bugs, agla task).

## App chalana
`npm install` (pehli dafa), phir `npm run dev` aur browser mein http://localhost:3000 . Check: `npm run check`.
Code: `src/app` (pages), `src/components`, `src/lib` (translations `lib/i18n`, menu `lib/navigation.ts`), rang `src/app/globals.css`. Har naya UI text dono translation files mein.

## Database
`npm run db:update` nayi migrations lagata hai (data rehta hai). `npm run db:test` RLS tests. Docker na ho (Linux): `bash scripts/db-test/run.sh` (sirf stand-in, asal check db:test).
Pehla Owner: account banne ke baad Studio SQL editor mein `select app_private.bootstrap_owner('email');` (4c mein).
Browser tables sirf parhta hai; role/status sirf functions `set_active_role`, `admin_set_user_roles`, `admin_set_user_status` se badalte hain. Nayi table: grant + RLS + test lazmi.

## Local setup note
Owner ke PC par `git pull` ruke kyunke `package-lock.json` badli hai: `git restore package-lock.json`. Pull ke baad `npm ci` chalayen (lock file nahi badalta).
Node 24, Git aur Docker Desktop owner ke PC par hain. Local Supabase se pehle Docker engine start karna hai (28 Nov ko reachable nahi tha).

## Naye AI ke liye message
> Repo: https://github.com/aza111222/Artsome-Creations . PROJECT.md parho aur agla adhoora task karo.
