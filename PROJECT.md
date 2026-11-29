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
| `references/` | Logo, logo animation, sidebar/chat structure reference |
| `Dashboards and pages/` | Purane Stitch designs. Sirf reference, follow karna lazmi nahi |
| `.agents/skills/` | Project skills (`framecraft` mein project rules) |

"FrameCraft" purana/internal naam hai. UI mein hamesha "Artsome Creations".

## Halat (repo check, 30 Nov)
**Complete:** requirements, plan, pages list, schema draft, permissions draft, setup guide, logo files, skills.
**Adhoora:** poora app. Koi app code, `package.json`, SQL migration ya test nahi hai.
**Toota hua:** chalane layak code nahi, is liye code bugs nahi. Docs ke gaps neeche hain.
**Secrets:** basic pattern scan mein koi key nahi mili.

## Faisle
- Handoff ke baad Salesperson client chat mein rahe, project mein sirf status. Budget, quote, deadline, approvals band.
- Active role ki hi permissions, UI aur database dono par.
- Phase 1 payments manual: client receipt/transaction ID de, Accountant verify kare.
- Phase 1 mein Admin/Owner ki basic user management aur Owner refund approval.
- Reference screenshot se sirf sidebar aur chat page ka structure.
- Baqi business rules requirements file mein.

## Docs ke gaps (code se pehle theek karne hain)
- [ ] Brief ka "budget range" schema mein nahi. Restricted budget table mein ho, Artist ko nazar na aaye
- [ ] Help request par PM notification plan/permissions/schema mein nahi
- [ ] Hiring applications ke liye public job apply page nahi
- [ ] Invite Links page pages list mein alag nahi
- [ ] Staff Messages sirf PM aur Artist ke pages mein; baqi staff ke bhi chahiye
- [ ] Dashboard par full sidebar pages list mein saaf likhna
- [ ] Commission ka paid status schema mein nahi
- [ ] Client revision ke baad task wapas artist tak jane ka rasta saaf likhna
- [ ] Phase 1 ko chote approval hisson mein baantna; hosting CPU test foundation ke baad

## Open sawal (owner se confirm karne hain)
Suggested values, abhi approve nahi:
1. Commission: advance ka 10%, settings se badle, har Salesperson ka alag
2. Reminders: 24 aur 72 ghante; 72 par Sale Lead alert
3. Previews 6 mahine; delete se 14 din pehle warning + Owner approval; financial records delete na hon
4. Repeat client: pichla Salesperson. Landing form lead: unassigned queue
5. Repeat project par commission milegi ya nahi
6. Refund "kaam ke hisab se" ka hisab kaise ho

## Tasks (ek waqt mein ek)
1. [ ] Open sawal confirm, docs ke gaps theek
2. [ ] Owner plan approve kare
3. [ ] Next.js app skeleton: theme, fonts, logo, language toggle, sidebar layout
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
- Plan approval se pehle app code nahi.
- `.env` aur secrets kabhi commit ya chat mein nahi.
- Session ke end par ye file update karo (halat, faisle, bugs, agla task).

## Local setup note
Node 24, Git aur Docker Desktop owner ke PC par hain. Local Supabase se pehle Docker engine start karna hai (28 Nov ko reachable nahi tha).

## Naye AI ke liye message
> Repo: https://github.com/aza111222/Artsome-Creations . PROJECT.md parho aur agla adhoora task karo.
