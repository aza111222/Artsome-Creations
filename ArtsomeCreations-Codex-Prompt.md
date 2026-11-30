# Artsome Creations: Website aur Work Management System

## Project
2D animation, illustration aur character design studio ki website (landing page) aur complete work management system.

- Services: 2D animation, illustration, character design, emotes/stickers, VTuber assets
- Interface: English aur Roman Urdu (language toggle)
- Currency: client payments USD, salaries PKR
- Stack: Next.js, TypeScript, Tailwind, shadcn/ui, Supabase
- Hosting: abhi local, baad mein free hosting (Cloudflare). Domain abhi nahi hai.
- Devices: Client portal aur landing page mobile-first. Team dashboards desktop-first, mobile par bhi chalein.

## UI
- Dark aur light dono modes (toggle ke saath, system setting bhi follow kare), fonts Outfit + Hanken Grotesk
- Existing dashboard designs sirf reference hain, unhein follow karna lazmi nahi. Behtar modern UI/UX bana sakte ho. Dashboards simple rakho
- Colors theme tokens mein rakho taake brand colors asani se badal sakein
- Smooth micro-animations (buttons, toggles, tabs, cards, popups, notifications, progress bars), zyada tar 150-300ms, reduced-motion support
- Landing page par GSAP, system mein Motion library

## Brand colors (suggested)
- Logo orange #F05926
- Dark: background #181818, cards #232323, border #363636, text #F7F5F3, muted #ABA5A0, button #F05926 with text #FFFFFF
- Light: background #FAF8F6, cards #FFFFFF, border #E8E2DD, text #2C2C2C, muted #6B6560, button #F05926 with text #FFFFFF
- Status: success #22A06B, warning #E8A317, error #D92D4A, info #3B82F6 (icon ya label ke saath)

## Layout structure (references sirf structure ke liye, design naya ho sakta hai)
- Dashboard: full sidebar (icon + label) aur content.
- Jis section mein list ya sub-pages hon (Projects, Messages waghera): click par main sidebar collapse ho kar icon rail bane (tooltip aur badge ke saath), us ke saath second sidebar khule (search, filters/tabs, list), phir main content.
- Zaroorat wale pages (project room, chat) par right side collapsible details panel.
- Dashboard par wapas aane se full sidebar wapas aaye. Jis page mein list nahi, us par second sidebar na khule.
- Second sidebar aur right panel hide ho sakein, user ki pasand save ho.
- Choti screen: right panel drawer bane. Mobile: ek waqt mein ek panel (list -> detail, back button).
- Sidebar ki animation smooth, 200-250ms.
- Ye structure sab roles mein ek jaisa reusable layout component ho.

## Language toggle
- English aur Roman Urdu, har user ki pasand save ho. Client portal, team dashboards aur landing page par.
- Roman Urdu asaan aur aam bolchal wali ho, purani ya kitabi nahi. English words mix kar sakte ho, maslan "Revision Chahiye", "Kya Update Hai?", "Payment Pending Hai".
- Shuru se translation files use karo, text code mein hardcode na ho.
- User ka likha content (brief, chat) auto-translate na ho. Official documents English mein.

## Announcements
- Banane wale: Owner, HR, Admin, Accountant.
- Audience: sab staff, specific department, ya selected log.
- Sirf chuni hui audience dekh sake (RLS). Notification aur read status.

## Reports aur documents (one click, preview + PDF)
- Daily report aur work summary (har role sirf apne ijazat wala data)
- Payslip (PKR): salary Owner approval ke baad. HR aur Accountant banayein, employee sirf apni dekhe.
- Employee letters aur job offer: HR banaye, hiring Owner approval ke baad. Editable templates.

## Discord aur WhatsApp (Phase 4)
- Project brief references ke saath one click mein Discord ya WhatsApp par bhejna. Budget aur client contact shamil na hon. Files ke liye secure, expire hone wale links.
- Discord/WhatsApp message se references ke saath naya brief draft banana. Save se pehle user review kare.
- Discord: webhook aur bot. WhatsApp: shuru mein share link; auto send/import ke liye WhatsApp Business API ki limits aur kharcha pehle check karo.

## Roles
Client, Salesperson, Sale Lead, Project Manager (PM), Artist, Accountant, HR, Admin, Owner.
Ek user ke multiple roles ho sakte hain (role switcher). Users Admin aur Owner banate aur band karte hain.

## Project flow
1. Client khud account banata hai (email verify), ya Salesperson usay invite link bhejta hai (7 din valid, naya ban sakta hai).
2. Client password ya Google se login karke brief deta hai. Sab services ka ek form. Purana client khud naya project bana sakta hai.
   Lazmi fields: service type, description, references, size/output format, deadline, budget range.
3. Salesperson project Sale Lead ko transfer karta hai. Us ke baad project mein Salesperson sirf status dekhta hai.
4. Sale Lead quote, deadline aur free revisions ki limit set karta hai. Client accept ya counter offer karta hai. Client usage-rights agreement e-accept karta hai.
5. Client 50% advance deta hai (PayPal ya bank). Accountant confirm aur approve karta hai. Salesperson ki commission advance par banti hai.
6. Sale Lead project PM ko bhejta hai.
7. PM skills, workload, availability/leave aur deadline record dekh kar ek main artist assign karta hai. Artist reject nahi kar sakta. Ek artist ke paas multiple projects ho sakte hain.
8. Artist project ke tasks khud banata hai.
9. Har task: Artist -> PM check -> Sale Lead -> Client (approve ya revision, one click).
10. Client approval tak agla task locked. PM ya Sale Lead unlock kar sakte hain. Jawab na aaye to reminders aur Sale Lead ko alert.
11. Sab tasks approve hone par baqi 50% payment. Accountant confirm kare. Tab tak watermark preview, us ke baad final files.
12. Project complete: client rating, aur client ki ijazat se kaam portfolio mein.

## Rules
- Chat: Client sirf Salesperson aur Sale Lead se. Team chat sirf staff ke liye.
- Extra revisions: Sale Lead case by case faisla kare.
- Deadline extension: Artist request -> PM -> Sale Lead approve.
- Hold / Cancel: Sale Lead.
- Refund: kaam shuru hone se pehle full, baad mein kaam ke hisab se. Owner approve kare, Accountant process kare.
- Reassign: PM naya artist de sakta hai, purana kaam aur history saath jaye.

## Help request
- Main artist hi project ka zimedar hai.
- Wo dusre artist ko seedhi task help request bhejta hai, PM ko notification. Helper reject kar sakta hai.
- Helper saare tasks dekhe: assigned upar, baqi locked.
- Helper ka kaam pehle main artist check kare. Time helper ke naam count ho.

## Permissions (Supabase RLS se enforce karo, sirf UI se nahi)
- Client sirf apne projects dekhe.
- Artist ko project budget, client contact details aur doosre artists ki salary/time nazar na aaye.
- Screenshots: employee apne dekhe; baqi sirf HR, PM, Owner.
- Chat aur files par bhi yehi rules lagen.

## Role features
- Client: progress timeline, quote, payments, chat, approvals, invoices/receipts, final files
- Salesperson: leads (contacted, interested, invited, won, lost), follow-up reminders, invite links, sales targets, commission report
- Sale Lead: quotes, counter offers, deadlines, approvals, hold/cancel
- PM: assignment, kanban, workload calendar, deadline risk alerts
- Artist: projects, tasks, timer, help requests, version upload, asset library (brushes, rigs, references)
- Accountant: payment approvals, invoice/receipt PDF, payment reminders, project profit. Admin se bills aur daily expenses, HR se salary aur commission, Sale Lead se project payments. Owner draws ko expense aur profit se alag rakho.
- HR: attendance, leave approval, salary (monthly, hourly, per project), performance reports, hiring (job post, applications, interview)
- Admin: users, bills, petty cash, stock, repairs, tool access, vendors
- Owner: cash/profit overview, direct draws, approvals (bara kharcha, salary, hiring, refund). Bare kharche ki limit Owner settings se badle.
- Sab ke liye: image aur video frame comments, file version history aur side-by-side compare, activity log, announcements, calendar, global search, notifications

## Time tracking
Task par Start/Pause. Idle detection. Random screenshots sirf timer chalne par. Employee ko saaf bataya jaye. Poori idle detection aur automatic screenshots desktop app mein (Phase 4).

## Files
Previews Supabase Storage mein, bari source files Google Drive link. Free tier ki limits check karke batao.

## Landing page
Animated hero + showreel, portfolio, services, client reviews, team, order/quote form. Form ki entry Salesperson ke liye nayi lead bane.

## AI aur tools (Phase 5)
- Artist: background remover (BiRefNet, browser mein), storyboard suggestions (text shots), color palette extractor, emote resizer (Twitch, Discord, YouTube), file converter/compressor
- Client: brief likhne mein madad aur missing info check
- Salesperson: outreach message drafts
- Accountant: receipt se data parhna (insaan confirm kare)
- Owner: weekly business summary
- Sab roles: brief summary, task suggestions, message drafts
Free providers se shuru, provider badalne ka option rakho, API keys sirf server par. Private client ya payment data aise free API ko na bhejo jo usay training mein use kare. Har library aur model ki license commercial use ke liye check karo.

## Owner ke baad ke faisle (30 Nov 2026)
- Landing form ki nayi lead: us active Salesperson ko auto mile jis par sab se kam open leads hon. Active = chutti par nahi aur status "available". Barabar hon to usay jise sab se pehle lead mili thi. 24 ghante mein rabta na ho to Sale Lead ko alert, wo reassign kar sake. Koi active na ho to unassigned list.
- Repeat client usi Salesperson ke paas jo usay laya. Wo khud kisi aur Salesperson ko de sake: temporary (sirf ek project) ya permanent.
- Commission advance par: pehla project 10%, usi client ke agle projects 5%. Temporary pass: us project ki poori commission lene wale Salesperson ko. Permanent pass: aage ke projects ki commission naye Salesperson ko, repeat rate par.
- Payment aur client reply reminders 24 aur 72 ghante; 72 par Sale Lead ko alert.
- Previews 6 mahine; delete se pehle warning aur Owner approval.
- Kaam shuru hone ke baad refund: mukammal tasks ke hisab se Sale Lead raqam propose kare, Owner approve, Accountant process.
- Commission rates, lead assignment aur reminder timings Owner ya Admin settings se badal sakein.

## Design feedback (30 Nov 2026, preview owner ne approve kiya)
- Buttons dono modes mein logo orange #F05926 aur safed bold text (16px). Orange par kala text nahi. Contrast 3.4:1 hai, owner ne bright rang ko tarjeeh di.
- Text field focus par orange ring nahi, halka neutral border. Buttons/links par keyboard focus ring rahe.
- Progress purane block bars ke bajaye patli smooth bar aur step markers. Sidebar/list mein selected item par outline box nahi, halka background.
- Dashboard preview video 16:9. Payments har project ke naam ke saath alag dikhen.
- Revision maangte waqt likhna lazmi ke kya badalna hai; video time aur reference image optional; bachi hui free revisions dikhen.
- Chat se Project Room (aur wapas) jane par wahi project selected rahe.
- Lists mein filters aur unread badge: Chats (All, Unread, Needs review), Projects (All, Needs review, In progress, Completed).
- Dashboard review card ka daayan hissa video ke saath upar se neeche align ho, beech mein center nahi.
- Chat ka send button: WhatsApp jaisa gol button, paper plane icon (accessible label ke saath).
- Shared files (chat side panel aur Project Room): naam ki list ke bajaye thumbnails. Tabs Media / Files / Links ginti ke saath; video par play aur length; click par wahin bara preview (team ke kaam par PREVIEW watermark).
- Project Room mein har task ke saath image ya video icon aur file ginti (paper clip nahi); status labels barabar chaurai aur columns seedhi line mein; row khulne par wahin thumbnails aur preview. Client ko sirf approved aur uske review wale kaam ki files; team ke review se pehle wali files nahi; locked task par kuch nahi. Database permissions mein bhi yehi rule.
- Har chat mein message search (WhatsApp jaisa side panel, match highlight, result par click se message nishan). Sirf usi chat ki search jis ki user ko ijazat ho. Tareekh se search baad mein.
- Left sidebar search: Messages mein chat ke naam aur saari (ijazat wali) chats ke message; My projects mein project, task aur file ke naam. Results groups mein, match highlight, click par seedha wahan.
- Project details panel halka: Next step, Payment (baqi raqam, bar, details link), Deadline, Free revisions. Service, format aur contacts band "Project info" mein. Alag Message button nahi.
- Login page par naye client ke liye "Request a quote" (account nahi banta, nayi lead banti hai). Login ke liye Phase 1 mein ye form chahiye hoga.
- (Owner faisla, 1 Dec; invite-only wale purane faisle ki jaga) Client khud bhi account bana sakta hai (email ya Google). Email verify karna zaruri. Naya account sirf Client role, sirf apna data; us ki lead banti hai aur usi qaide se Salesperson ko milti hai. "Request a quote" (account ke baghair) aur Salesperson ka invite link dono rahenge. Staff accounts sirf Owner/Admin banayein.

## Phases
1. Login, roles, language toggle, Client -> Salesperson -> Sale Lead -> Accountant -> PM -> Artist ka poora flow, help request, chat, files/comments, app + email notifications
2. HR, Admin, Owner, expenses, salary, hiring, announcements, reports, payslips, letters, job offers
3. Landing page aur portfolio
4. Desktop app (screenshots, idle detection), WhatsApp aur Discord notifications, brief share aur import
5. AI features aur artist tools

## Codex, ab kya karna hai
1. Mere designs (sirf reference) aur installed skills parho.
2. Ye file "framecraft" skill (.agents/skills/framecraft/SKILL.md) aur docs mein save karo.
3. Jo rules adhoore ya takrate hon un par mujhse options ke saath sawal poocho, ek waqt mein 3-4.
4. Phir plan, pages list, database schema aur role permissions banao. Abhi code mat karo.
5. Free hosting (Cloudflare par Next.js) aur free services ka current official tareeqa aur limits check karke batao.
6. Har phase ke baad test karo, Git commit karo aur meri approval lo.
7. Mujhe simple Roman Urdu mein jawab do.
