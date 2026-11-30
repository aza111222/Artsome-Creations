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
| `docs/design/` | Design preview ka source (Claude Design canvas: https://claude.ai/artifact/359cJrNWT925HLBLgyLE2v ). Logo `/_blob/` links sirf canvas par chalte hain; asal files `references/` mein |
| `references/` | Logo, logo animation, sidebar/chat structure reference |
| `Dashboards and pages/` | Purane Stitch designs. Sirf reference, follow karna lazmi nahi |
| `.agents/skills/` | Project skills (`framecraft` mein project rules; kaun kab: `AGENTS.md`) |

"FrameCraft" purana/internal naam hai. UI mein hamesha "Artsome Creations".

## Halat (repo check, 30 Nov)
**Complete:** requirements, plan, pages list, schema draft, permissions draft, setup guide, logo files, skills.
**Design:** pehli 4 screens ka preview approved.
**Adhoora:** poora app. Koi app code, `package.json`, SQL migration ya test nahi hai.
**Toota hua:** chalane layak code nahi, is liye code bugs nahi.
**Secrets:** basic pattern scan mein koi key nahi mili.

## Faisle
- Handoff ke baad Salesperson client chat mein rahe, project mein sirf status. Budget, quote, deadline, approvals band.
- Active role ki hi permissions, UI aur database dono par.
- Phase 1 payments manual: client receipt/transaction ID de, Accountant verify kare.
- Phase 1 mein Admin/Owner ki basic user management aur Owner refund approval.
- Reference screenshot se sirf sidebar aur chat page ka structure.
- 30 Nov ke faisle (lead auto assignment, commission 10%/5%, client pass, settings Owner/Admin): requirements ka aakhri "Owner ke baad ke faisle" section.
- Payment/reply reminders: 24 aur 72 ghante; 72 par Sale Lead ko alert.
- Previews 6 mahine; delete se pehle warning aur Owner approval.
- Repeat client usi Salesperson ke paas jo usay laya tha. Woh chahe to kisi aur Salesperson ko de sakta hai: temporary (sirf ek project, masroof ho to) ya permanent.
- Refund: mukammal tasks ke hisab se Sale Lead raqam propose kare, Owner approve kare, Accountant process kare.
- Baqi business rules requirements file mein.

## Open sawal
Abhi koi nahi. Docs ke 9 gaps 30 Nov ko theek ho gaye.

## Tasks (ek waqt mein ek)
1. [x] Open sawal confirm, docs ke gaps theek
2. [x] Owner ne plan approve kiya (pehle 4 screens ka design, phir code)
2b. [x] Design preview owner ne approve kiya (30 Nov). Faisle requirements ke "Design feedback" section mein; build karte waqt `docs/design/` ko reference rakhein
3. [ ] Next.js app skeleton: theme, fonts, logo, language toggle, sidebar layout (agla qadam, plan ka 1A)
4. [ ] Supabase setup, login, roles, role switch, RLS tests
5. [ ] Cloudflare Free CPU trial
6. [ ] Lead -> invite -> brief -> quote -> advance approval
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

## Local setup note
Node 24, Git aur Docker Desktop owner ke PC par hain. Local Supabase se pehle Docker engine start karna hai (28 Nov ko reachable nahi tha).

## Naye AI ke liye message
> Repo: https://github.com/aza111222/Artsome-Creations . PROJECT.md parho aur agla adhoora task karo.
