# Framecraft implementation plan

**Maqsad** — Artsome Creations ki website, client portal aur studio work management ko paanch testable phases mein banana.

**Architecture** — Ek Next.js app mein public website aur role-based workspace. Supabase Auth identity, Postgres business flow aur RLS, Storage private previews aur Realtime chat updates sambhale. Bari source files restricted Google Drive links se rahen. Hosting se pehle production build ko Cloudflare Workers par measure karein.

**Stack** — Next.js, TypeScript, Tailwind, shadcn/ui, Supabase, app mein Motion aur landing par GSAP.

**Source** — [Final prompt](../../../ArtsomeCreations-Codex-Prompt.md), [pages](../../pages.md), [database schema](../../database-schema.md), [role permissions](../../role-permissions.md), [local setup aur hosting](../../local-setup-and-hosting.md).

## Confirmed faisle

- **1B** Handoff ke baad Salesperson client chat mein reh sakta hai. Project access sirf status tak hai. Budget, quote, deadline changes aur approvals ki ijazat nahi.
- **2A** Active role ki permissions UI aur database dono par lagen.
- **3A** Phase 1 mein PayPal ya bank transfer manual verification. Client receipt ya transaction ID submit kare. Accountant advance aur final installment approve kare.
- **4A** Phase 1 mein Admin/Owner ki basic user management aur Owner ka refund approval. Full dashboards Phase 2 mein.
- **30 Nov** Commission, lead assignment, client pass, reminders, preview retention aur refund: requirements ka "Owner ke baad ke faisle" section. Revision par task wapas artist ko, phir dobara PM → Sale Lead → Client.

## Global rules

- Dark/light, system default, Outfit + Hanken Grotesk aur prompt ke brand tokens. English aur Roman Urdu translation files. Client portal aur landing mobile-first. Team dashboards desktop-first aur mobile compatible. Motion mein reduced-motion support aur prompt ke interaction timings.
- App ke route groups public, sign-in aur protected workspace ke hisab se hon. Feature folders mein workflow aur input validation. Supabase migrations aur RLS tests supabase directory mein. Browser flows end-to-end test directory mein.
- Phase ke end par local tests, relevant browser/device checks aur Git commit. Usi phase ka result approval ke liye dein. Agla phase approval ke baad start ho.

## Phase 1 — Login se final delivery

Har hissa alag se test, commit aur owner approval ke baad agla.

### 1A Foundation
- [ ] **Foundation aur roles** — Local Next.js/Supabase, initial Owner bootstrap, email/password aur Google Auth, user management, session-level role switch, bilingual shell, sidebar aur settings. Check karein ke disabled account, forged role aur doosri tab ka purana role access lose karein.

### 1B Early hosting trial
- [ ] **Free hosting CPU test** — Foundation ke working routes (login/callback, role switch, ek list page, ek test PDF) par neeche diya CPU test.

### 1C Lead se advance
- [ ] **Lead se approved advance** — Lead stages, auto assignment (kam load, active), client pass, commission rates aur settings, follow-ups, targets, seven-day invite/reissue, unified brief, handoff, quote/counter, agreement e-accept, 50% receipt/transaction proof aur Accountant review. Check karein expired invite, changed quote version aur duplicate payment approval. Ek hi commission bane aur handoff ke baad Salesperson ko sirf status aur client chat mile.

### 1D Production
- [ ] **Production aur review** — PM workload/availability, one main artist, task sequence, timer, help (PM notification), client revision par task wapas artist ko, reassignment, version upload, PM → Sale Lead → Client review, revision, unlock, deadline extension, hold/cancel. Check karein helper doosre tasks edit na kare, time helper ke naam ho, purana kaam reassignment par rahe aur purana submission approve na ho.

### 1E Chat aur files
- [ ] **Chat, files aur notifications** — Separate client/staff chat, private previews, media comments, version compare, source links, activity, search, calendar, in-app/email reminders. Check karein client doosre client ka project via URL, search, Realtime, attachment ya download se access na kar sake. Email retry duplicate message na bheje aur deadline reminder Sale Lead tak pohnche.

### 1F Close
- [ ] **Final installment aur close** — Approved tasks ke baad final 50%, invoice/receipt preview aur PDF, watermark/final delivery gate, rating, portfolio consent aur refund workflow. Check karein unchecked final payment par direct file/Drive access available na ho. Work start se pehle full refund, baad mein proposal + Owner approval + Accountant processing verify ho.
- [ ] **Aakhri hosting check** — CPU test dubara sab critical routes par. Login, role switch, quote approval, chat load, files aur PDFs ka hosted smoke test karein. Real client email test se pehle custom SMTP configure karein. Phase review mein failed ya deferred hosting checks record karein.

## Phase 2 — Staff aur finance

- [ ] HR employee profiles, attendance, leave, performance, monthly/hourly/per-project salary aur hiring. Admin vendors, bills, petty cash, stock, repairs aur tools. Owner cash/profit, draw ledger aur configurable large-expense limit.
- [ ] Owner salary, hiring aur large-expense approvals, payslips, letters aur job offers, scoped daily/work reports preview aur PDF. English document templates editable hon. Accountant ko Admin, HR aur Sale Lead se allowed inputs milen.
- [ ] Staff/department/selected announcements, notifications aur read status. Test karein approval se pehle payslip/job offer issue na ho, employee doosre ka payslip na dekhe, private announcements leak na hon aur Owner draw profit/expense mein na jaye.

## Phase 3 — Landing aur portfolio

- [ ] Animated hero, logo motion/loader reference, showreel, consented portfolio, services, reviews, team aur order/quote form. Form se sales lead bane. `design-taste-frontend` aur GSAP sirf landing par apply hon. Test karein mobile layout, reduced-motion, form delivery aur missing consent par publish block.

## Phase 4 — Desktop aur integrations

- [ ] Desktop idle detection aur random screenshots sirf timer par visible notice ke saath. Staff access aur screenshot recording tests karein. App permissions aur retention policy publish se pehle approve ho.
- [ ] Discord webhook/bot aur WhatsApp share link se shuru karein. Auto-send/import se pehle WhatsApp Business API ke official rules, costs aur permissions check karein. Phase 4 mein brief share, notifications aur import draft flow test karein. Budget/contact redact hon, reference links expire hon aur imported draft user review ke baad save ho.

## Phase 5 — AI aur artist tools

- [ ] Artist tools, client brief help, outreach drafts, verified receipt extraction, Owner summary aur role-scoped brief/task/message help. Free provider se start karne se pehle license, commercial terms, training use aur quotas check karein. Provider replace ho sake aur keys server par rahen. Test karein private client/payment data unsuitable provider ko na jaye aur extracted receipt human confirmation ke baghair finalize na ho.

## Hosting risk — Cloudflare Workers Free

Free Worker ko **10 ms CPU per HTTP request** milte hain. Network wait CPU time mein count nahi hota. Next.js server rendering, auth/session work, large payload parsing aur PDF generation is limit ko cross kar sakte hain. Limit regularly cross ho to Worker request terminate ho sakti hai. Kam traffic ka matlab per-request CPU ka masla solve hona nahi. [Cloudflare limits](https://developers.cloudflare.com/workers/platform/limits/#cpu-time)

1. 1B mein aur phir 1F mein real Free Worker trial karein. Login/callback, role switch, project list aur detail, chat load, payment approval aur invoice PDF ko production-like test data ke saath cold aur warm runs mein measure karein. Har route ka CPU p95, maximum aur CPU-limit errors note karein.
2. Proposed release gate: critical routes ka CPU p95 8 ms ya kam ho aur test run mein zero CPU-limit errors hon. Free hosting ka faisla measured results se hoga. Public pages ko static serve karein, dashboard payload paginate karein aur private HTML/data ko shared cache mein na rakhein. PDF ya media work heavy ho to client-side authorized PDF ya alag background processing ka option evaluate karein.
3. Optimization ke baad dubara measure karein. Limit phir bhi hit ho to local/preview jari rakhein aur less server rendering ya Workers Paid ka faisla user ki approval ke liye laayein. [Cloudflare Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) · [OpenNext adapter](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)

## Approval mein dekhne wale proposed rules

- Phase 1 mein basic availability aur timer. Full leave management Phase 2 aur desktop idle/screenshot Phase 4. Ek user ke liye ek active timer.
- Admin Owner-level grants edit na kar sake. PM screenshot access apni supervision scope tak ho. Announcements ki audience publish ke waqt save ho.
- Commission, lead assignment, reminders, retention aur refund ke faisle owner ne 30 Nov ko confirm kiye; requirements file mein likhe hain.
