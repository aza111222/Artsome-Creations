# Artsome Creations: Project handoff

> Naya AI: pehle ye file parho, phir `ArtsomeCreations-Codex-Prompt.md` aur sirf woh files jo current task ko chahiye.

Aakhri update: 3 Dec 2026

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

## Halat (1 Dec)
**Complete:** requirements, plan, pages list, schema draft, permissions draft, setup guide, logo files, skills.
**Design:** pehli 4 screens ka preview approved.
**Bana hua:** app skeleton (theme, fonts, logo, English/Roman Urdu, sidebar/drawer, khali dashboard/projects/messages), local Supabase, roles + RLS, aur 4c: sign up, email confirm, login, password reset, session, sign out. App pages ab login ke baghair nahi khulte; disabled account roka jata hai; greeting login wale user ke naam se.
**4c ki testing:** owner ke PC par asal Supabase ke saath chala (1 Dec); Owner account ban gaya. Baad ka izafa (confirm password, show password; branch `claude/password-confirm`) cloud mein nakli auth server se test hua.
**Adhoora:** Google login (button sirf batata hai ke set nahi; Google credentials chahiye), quote form kuch nahi bhejta, koi project data nahi. Right details panel tab banega jab project data hoga. shadcn abhi install nahi.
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

- (30 Nov) Header: language ke liye chhota gol button jo chalu zubaan (EN / UR) dikhaye (bara toggle owner ne reject kiya), icon buttons baghair border. Greeting naam ke saath (profile ka `display_name`).

- (1 Dec) Client khud account bana sakta hai (email/Google, email verify zaruri), sirf Client role; lead banti hai. Quote form aur invite bhi rahenge. Staff accounts sirf Owner/Admin.

- (1 Dec) Naya password screen Google jaisi: "Confirm password" aur "Show password".
- (1 Dec) Password aur email ke steps alag screens: upar chhota logo, beech mein patla orange icon (baghair circle), heading, chhoti line, action, "Back to sign in" (`components/auth/auth-parts.tsx` ka `AuthPage`). Owner ne sirf structure pasand kiya; rang aur style hamare.

- (1 Dec) 4d design approved (canvas board "5. Users and role switch"): header mein role switch; Users page par "All users" (table, on/off switch, daayein panel: roles, reset link) aur "Role access" (sirf dekhne ke liye). Login par pichli dafa wala role, pehli dafa staff role. Naya staff khud sign up kare, phir Owner/Admin role de ("Add staff" invite baad mein, secret key chahiye).
- (1 Dec) Daayan user panel aage user ka control center banega; jo hissa bana nahi us ka khali tab na dikhe:
  - Details (naam, phone, address, photo): roles ke baad. Phone/address sirf user khud, Owner, Admin, zarurat ho to HR.
  - Projects: task 6 ke saath. Tasks: task 7 ke saath. Chat ki ijazat on/off: task 8 ke saath. Admin ka kisi ki chat parhna alag faisla hai (abhi rules mein nahi).
  - Email Owner/Admin sirf dekhein; badle sirf user khud (naye email par confirm). Password admin set na kare, sirf reset link.

- (2 Dec, owner ne design approve kiya, canvas boards 9, 9b, 9c, 10, 11) **Naya style "quiet and light"** (purane 30 Nov "charcoal sidebar" ki jagah): halki sidebar, kam borders, orange sirf main button aur dhyan wali cheezon par. Bear icon khuli aur band dono sidebar mein (full logo sirf login par). Naya UI isi style mein banega; purani screens task 6a-2 mein is style par aayengi.
- (2 Dec) Jahan doosra sidebar/list ho (client inbox, lead drawer) wahan main menu sirf icons mein collapse. Har khuli sidebar ya side panel mein collapse icon (left ya right). Panel mein ek hi "Edit", har section ka nahi.
- (2 Dec) Lead stages khud agay badhte hain (drag drop nahi): New (brief ya quote request aaye) -> Contacted (Salesperson pehla reply) -> Interested (client brief confirm kare) -> Invited (invite link) -> Won (Sale Lead ko handoff); Lost haath se. Leads page par sirf Cards aur List views, tabs: Needs me, All, har stage, Lost. Page "Needs me" par khulta hai.
- (2 Dec) Brief ke 2 raaste: client khud form (wizard, ek sawal ek waqt, neeche live estimate), ya pehle sales se chat; Sale Lead message par "Add to brief" (idea, link, reference) karta hai, brief client ko confirm ke liye jata hai. Estimate khud nikalta hai; client ka budget kam ho to Sale Lead chhota scope suggest kare (scenes, characters, length kam).
- (2 Dec) Services: frame by frame, rigged character, GIF, stream overlay, static emotes, animated emotes, video editing, something else. Output formats service ke hisab se. Rates abhi SAMPLE hain (`service_rates`), asli rates owner baad mein batayega, Owner/Admin ki settings se badlenge.
- (2 Dec) Process: har UI publish/dikhane se pehle khud screenshot lekar check (canvas: artifact-emulator skill; app: Playwright). Owner ne galti par tok diya tha.

## Open sawal
Abhi koi nahi. Docs ke 9 gaps 30 Nov ko theek ho gaye.

## Tasks (ek waqt mein ek)
1. [x] Open sawal confirm, docs ke gaps theek
2. [x] Owner ne plan approve kiya (pehle 4 screens ka design, phir code)
2b. [x] Design preview owner ne approve kiya (30 Nov). Faisle requirements ke "Design feedback" section mein; build karte waqt `docs/design/` ko reference rakhein
3. [x] Next.js app skeleton: theme, fonts, logo, language toggle, sidebar layout. UI polish branch `claude/ui-polish` owner ne approve kiya (charcoal shade 1; khali projects box mein "New project" button: solid logo orange, 14px text, abhi juda nahi, task 6 mein judega)
4. [ ] Supabase setup, login, roles, role switch, RLS tests (jari)
   - [x] 4a Local Supabase config (`supabase/config.jsonc`, client sign up + email verify); 1 Dec ko owner ke PC par chal gaya (Studio http://localhost:54323)
   - [x] 4b Profiles, roles, active role per session, audit log aur RLS (`supabase/migrations`). 1 Dec: owner ke PC par `npm run db:test` 38/38 PASS
   - [x] 4c Login, sign up (email verify), password reset, session, pehla Owner account. 1 Dec: owner ke PC par check ho gaya
   - [ ] 4d Role switch aur user management (owner PC par test ho raha; band account turant rokne ka fix branch `claude/session-guard`)
5. [x] Cloudflare Free CPU trial (2 Dec): online chal raha hai, median CPU ~10.5 ms (free hadd 10 ms) = kinare par. Launch se pehle dobara napna; Workers Paid ($5/mahina) ki taiyari. Neeche "Cloudflare (task 5)"
6. [ ] Lead -> sign up ya invite -> brief -> quote -> advance approval (jari, chhote hisson mein)
   - [x] 6a-1 Database: `service_types`, `service_rates`, `salesperson_status`, `leads`, `lead_briefs`, `lead_events`, `estimate_brief`, `create_brief`, auto assignment (migration `20261202150000_leads_briefs.sql`; online lag gaya aur rolled-back block mein test hua; pgTAP file `02_leads_briefs.test.sql` owner PC par chalani hai)
   - [x] 6a-2 App shell quiet style: halki sidebar (sirf `--side-*` tokens `globals.css` mein; bear icon, header ka collapse button pehle se tha). Screenshot se check (cloud mein, nakli Supabase)
   - [x] 6a-3 Client New order wizard (button and title say "New order") (4 steps, live estimate bar, /projects/new; checked by screenshots in all states)
   - [x] 6a-4 Leads page `/leads` (Salesperson, Sale Lead): Cards + List, tabs (Needs me, All, stages, Lost), drawer (follow up, Mark as lost), menu shrinks to icons when drawer opens. DB: `save_follow_up`, `mark_lead_lost` (migration `20261203090000_lead_actions.sql`, online lag gaya aur test hua; pgTAP `03_lead_actions.test.sql` owner PC par chalani hai). Screenshot se check (nakli Supabase). Abhi NAHI bana: "New lead" button (form chahiye), "Open chat"/"Send to Sale Lead" (6a-5/6b), auto stage badalna (chat aur invite ke saath)
   - [x] 6a-5 Chat aur brief panel. Staff: `/leads/[id]` (Leads drawer > Open chat), chat + brief panel (Edit, "Add to brief" link aur right click, From the chat list, Send to client), stepper. Client: `/messages` list + `/messages/[id]`; brief panel sirf jab bheja gaya ho (sent/confirmed), Confirm ya Ask for changes. Naya client: Messages par "Talk to our team" (start_lead_chat). Auto stage: pehla staff reply = contacted, confirm = interested. DB migrations `20261203120000_lead_chat.sql`, `20261203130000_start_lead_chat.sql` (online lag gaye aur rolled back block mein test hue; pgTAP `04_lead_chat.test.sql` owner PC par). Live chat: Supabase Realtime. Abhi NAHI: files aur reference images (task 8), internal note, unread count
   - 6b (owner ne 2026-12-03 ko workflow badla): Salesperson hi quote bhejta hai (default rate par khud banta hai, zyada rakh sakta hai). Default se kam (lekin minimum se upar) = discount, pehle Sale Lead approve kare. Minimum se kam koi nahi (database rokta hai). Client accept → advance → Sale Lead approve → project PM ko. Sale Lead ke kaam: discount approval, team monitoring/scorecard, monthly targets, leads dobara baantna, chat mein shamil hona, Lost review (Theek hai / Dobara kholo / Galti thi + feedback ya warning; paise ki penalty app nahi lagati), advance approve, PM handoff. Lead source (Website, LinkedIn, Reddit, Instagram, Email, Referral, Fiverr/Upwork, Other) + reports (sources, lost reasons, pipeline).
   - [x] 6b-1 Studio settings `/settings` (sirf Owner, menu mein), tabs Rates aur Access. Rates: har service ka From, To (client ka estimate range) aur Minimum (alag table `service_rate_floors`; client aur Salesperson kabhi nahi parh sakte). Access: Owner switch se tay karta hai Sale Lead (default On) aur Admin (default Off) minimum dekh sakte ya nahi (`studio_settings`, `save_studio_setting`, migration `20261203160000_studio_settings.sql`). Aage ki studio settings isi page par naye tabs mein. Save `save_service_rates` (sirf Owner, sab ek saath ya kuch nahi; minimum ≤ From ≤ To ≤ 100,000). Migration `20261203150000_service_rates_admin.sql` online lag gaya aur rolled back block mein test hua; pgTAP `05_service_rates.test.sql`. Minimums abhi SAMPLE (From ka 80%)
   - [ ] 6b-2 Quote (Salesperson), discount approval (Sale Lead), minimum ka rok. Design boards "12. Quote and approval (6b-2)" aur "12b" canvas par (3 Dec), owner ne approve kiye. DB bana (3 Dec): migration `20261203170000_quotes.sql` (quotes, quote_lines, studio_numbers, service_production_hours, studio_capacity; preview/save/submit/withdraw/decide_quote, client_quote, save_quote_rules, save_production_hours, set_busy_until). Stand-in test (`scripts/db-test/run.sh`) mein sab tests PASS, pgTAP `06_quotes.test.sql` 24/24. Online lag gaya (3 Dec, connector `apply_migration` naam `quotes`) aur rolled-back DO block mein wahi 24 tests PASS; koi test data nahi bacha; security advisor mein sirf purani "leaked password protection" warning. **UI (3 Dec): Salesperson quote panel bana** (branch `claude/6b-2-quote`): chat page `/leads/[id]` ke side panel mein tabs Brief | Quote (brief confirm ho to Quote pehle khulta hai). Option 3 checklist (3 Dec shaam: owner ke kehne par board 12b ke qareeb kiya: header mein "Brief  Quote" + chhoti pill, peach "Next:" box, rows ke beech lines nahi, koi row box ya border nahi (3 Dec raat: owner ko left khali jagah aur border ajeeb lage), budget card poori chaurai mein aur us ke tools card ke bahar, dark mode mein peela neutral card + amber kinara, lines saadi list (pencil nahi; hover/press par halka rang + hint line), pill buttons, chhota line editor): "Next:" line, Brief confirmed, Items and price (line par tap: qty −/+ aur price each, Add item, hatana), peela budget card (Match budget: total + wajah dropdown; Make smaller: kam miqdar ke idea), Delivery date (client ki tareekh jaldi ho to 3 radio: earliest / rush fee / Sale Lead se poocho; client ki tareekh na ho to date field), free revisions, Message (optional). Send sab tick par on; discount ya jaldi date par button "Send to Sale Lead for approval". Draft khud save hota hai. Halat: Waiting (Take back to edit = `withdraw_quote`), Sent (Make a new version), Rejected (Sale Lead ka note). Chat mein `quote_sent` card. Code: `components/chat/quote-panel.tsx`, `lib/quote.ts` (+ tests), warn rang tokens `--warn-*`. Screenshot check: nakli Supabase `scripts/ui-check/fake-supabase.mjs` (sirf screenshot ke liye, asal rules nahi), har halat EN, Roman Urdu, dark, mobile. **Sale Lead approval UI (3 Dec, owner ne pasand kiya):** Sale Lead/Owner ko Quote tab mein "Aap ki manzoori ka intezar" (peela "kyun" card: discount+wajah, rush fee ya jaldi date; items; aam price; client total) aur 3 buttons: Approve and send, Change price or date (naya total/date + note zaroori), Say no (note zaroori). Discount hadd se zyada ho to Sale Lead ke liye Approve band (sirf Owner). `decide_quote` database mein hai; asal rules ki jaanch database karta hai. Code: `components/chat/quote-approval.tsx`; fake Supabase mein scenes approval, approval_early, approval_owner. Leads page par Sale Lead ke "Needs me" mein woh leads sab se upar jin ka quote manzoori ka intezar kare, Next step "Quote approval" (lead list `quotes(status)` saath laati hai; Salesperson ke liye yeh wajah nahi). Baqi: panel mein minimum dikhana (sirf jab Owner ijazat de). **Client quote (3 Dec, owner ke saath tay):** chat mein chhota card (Your quote · Quote N, valid until, total, hari bachat, delivery) aur sirf ek button **Review quote** aur neeche chhoti line "Accept after you check the details." (Accept nahi, taake client ko lage ke click se accept nahi hota). Review par right panel ka Quote tab khulta hai (client ko bhi Brief | Quote tabs, jab quote bheja ja chuka ho): items, regular price kata hua, discount, rush fee, total, delivery, revisions, Salesperson ka message, "Agla: X% advance", aur neeche **Accept quote** sirf yahin, pehle tasdeeq ("Total X, advance Y. Accept?"). Purana version chat mein "Quote 1 kata hua, Replaced by Quote 2". Data `client_quote` se (minimum, wajah, notes kabhi nahi). Code `components/chat/client-quote.tsx`. **"Haan, accept" abhi kuch nahi karta**: 6b-3 mein chalega. Accept ke baad (mashwara, 6b-3 design mein pakka): panel mein "Order" tab (total, delivery, advance ka status), project banne par "Project" tab. Advance kaise (bank transfer screenshot ya online payment) abhi tay nahi. Agla: 6b-3, Owner settings (rules, hours, busy until). Owner ke faisle (3 Dec):
     - Default price = rate ka From. Us se kam = discount (Sale Lead approve), minimum se kam kabhi nahi (database).
     - Deadline aur free revisions Salesperson quote mein khud rakhe.
     - Sale Lead approve kare to quote khud client ko jaye (Salesperson ko notification); Sale Lead price/date badal kar bhi approve kar sakta hai (minimum se upar), ya note ke saath mana.
     - Rush fee optional (Salesperson on/off), % Owner settings mein (sample 30%). Earliest date se pehle ki deadline: rush fee ya Sale Lead approval.
     - Earliest date = "Studio busy until" + kaam ke din. Abhi "busy until" manual: Sale Lead aur PM aapas ki sehmati se tay karte hain (Sale Lead jagah mangta hai, PM workload dekh kar batata hai) aur Owner bhi badal sakta hai (Aza, 3 Dec). Task 7 ke baad timer data se khud.
     - Quote 3 din valid (Owner setting). Advance % bhi Owner setting.
     - Max discount % Owner set kare (sample 15%). Us se zyada ho to Owner ki approval bhi. Har discount ki wajah lazmi (dropdown). Approved discount client ke quote card par dikhe (Regular price kata hua, "Your discount", Total); minimum, wajah aur internal note client ko nahi.
     - Naye Salesperson ke liye aasani (owner ne 6 points maane, 3 Dec): quote brief se khud tayyar, mushkil options band, seedhi zubaan, brief mein "kya missing hai", ready replies, training mode. Training mode mein Sale Lead naye bande ke quotes check karne ke liye khud ya kisi senior Salesperson ko laga sakta hai. Quote panel ke 3 options board "12b" par; owner ne **Option 3 (Checklist)** chuna (3 Dec): upar "Next:" line, items tick hote jayen, Send tab on jab sab tick. Board 12 ka scene A isi par update. Panel saada rahe (owner ko pehla halka design pasand): lines par tap karne se qty +/− aur price khulta hai; budget kam ho to chhota peela card "Match budget" / "Make smaller", jo tap par khulta hai. Total likhne par discount lines mein barabar % se baantta hai; har line minimum se upar check hoti hai. Motivation (targets, commission dikhana) baad mein alag discussion.
     - Production time: Owner shuru mein ek artist ke saath har service ke work hours rakhe (Settings, sample). Order hours = qty x hours; PM/Sale Lead workload dekh kar deadline tay karein. "Busy until" 6b-3 mein chalte orders ke hours / artists ke roz ke hours se khud nikle; task 7 ke baad timer data se hours update ke suggestion.
   - [ ] 6b-3 Client accept → advance → Sale Lead approve → project PM ko
     - Owner ke faisle (4 Dec): advance abhi **bank transfer + screenshot upload**. **Accountant** (ya backup mein Owner) bank dekh kar "Mil gaya" / "Nahi mila" (note zaroori, client ko jata hai). Sale Lead payment approve NAHI karta (beech mein nahi); "Mil gaya" ke baad Sale Lead ko "project shuru karein" (PM chunna, deadline dekhna), phir project PM ko. Sale Lead sab dekh sakta hai. Online payment (Google Pay / card) baad mein, jab owner gateway (masalan PayFast) par merchant account kholega; payment screen mein is ki jagah pehle se rakhni hai.
     - Owner ke faisle (4 Dec raat): **Sale Lead is flow mein nahi** (sirf notification). Accountant "Received" → project khud banta hai, lead Won. PM: ek PM ho to khud, warna Owner assign kare. **Chat ek hi**: har message par daur (sales / project). Client sab dekhe; beech mein line "Project started · Usman (PM) joined · Sara left"; upar "Aap ke project manager". **PM** sirf project daur ke messages + panel "Project scope" (brief, items aur miqdar BINA price, delivery, free revisions, Salesperson ka "Project details"); price, discount, payment kabhi nahi. **Salesperson** handoff ke baad chat se bahar; Leads Won tab mein sirf project status. Owner/Sale Lead sab dekhein. Rok RLS mein. PM client se seedha kaam ki baat kare. **Naya order** sirf "New order" button se (brief form ya sales chat), har order nayi chat; pehle wala Salesperson (active ho to) warna available. PM ke paas "Send to sales" (client project chat mein naya order maange to naya lead usi Salesperson ko). Client stepper mein icons (done ✓, abhi ka icon, baad khali). (4 Dec) Sale Lead aur Owner poori chat (sales + project) dekh sakte hain. **Project details** (PM ke liye description) Salesperson ki zimmedari: Order tab mein, brief se pehle se bhari (naam, services, length, references), Salesperson apni baatein jode; khali ho to Salesperson ke Needs me mein "Add project details"; payment check is se nahi rukta. Design board "13" (mock `6b3-design-v2.png`) owner ne approve kiya (4 Dec). (4 Dec raat) Alag "Project details" field NAHI: **confirm shuda brief hi project details** hai (Discord jaisa: Work, Details, Note, references); brief confirm ke baad pehle se lock hai. Agla chhota kaam: brief mein reference images upload (label ke saath).
     - **DB bana aur online laga (4 Dec, owner ki ijazat; connector `apply_migration` naam `orders`; rolled-back block mein 07 ke 33/33 tests PASS, koi test data nahi bacha, bucket bana; security advisor mein sirf purani leaked-password warning):** migration `20261204090000_orders.sql`: `studio_bank` (Owner), `orders` (code AC-1001..., total, advance %, status awaiting_advance/checking/advance_rejected/started, pm_id), `order_payments` (screenshot path, submitted/received/rejected, note), quote status `accepted`, chat `phase` (sales/project, trigger se), naye chat cards. Functions: accept_quote (client), submit_advance (client), decide_advance (Accountant/Owner; received → start_project: lead won, ek PM ho to khud join), assign_pm (Owner), save_bank_details (Owner), order_status, payments_to_check, project_scope (PM: brief + items bina price), projects_needing_pm. lead_side: Owner/Sale Lead staff, Salesperson start ke baad bahar, PM 'pm'. RLS: PM sirf project messages, orders/quotes nahi; Salesperson start ke baad koi message nahi; Owner leads dekhe. Storage bucket `payment-proofs` (private, 5 MB, jpg/png/webp/pdf, folder = order id). Test shim mein storage. pgTAP `07_orders.test.sql` 33/33, sab DB tests PASS. Storage upload policies ka asal check screens banne par (upload karke) hoga.
     - **UI bana (4 Dec raat, branch `claude/6b-2-quote`, nakli Supabase par screenshot se check; asal accounts se online test ABHI baqi):**
       - Owner Settings mein naya tab **Payments** (account title, bank, IBAN; IBAN check). `components/settings/payments-tab.tsx`.
       - Client: chat card "Review quote" → panel Quote tab → **Accept quote** (tasdeeq) → `accept_quote`. Phir panel tab ka naam **Order**: stepper (Quote ✓, Accepted ✓, Advance, Project starts; icons), advance raqam, bank transfer (IBAN apni line, copy buttons, reference AC-...), screenshot upload (jpg/png/webp/pdf, 5 MB) → storage `payment-proofs/<order id>/...` → `submit_advance`. Halatein: checking (screenshot dikhta, Replace), not found (peela card + Accountant ka note), started ("Your PM is Usman"). Neeche "Your quote" khulne wala. `components/chat/client-order.tsx`, `lib/order.ts` (+ tests).
       - Accountant (aur Owner): menu mein **Payments** `/payments`: list + screenshot (poora kholne ka link, PDF ke liye button), Expected/Reference/Sent, **Received** (tasdeeq: project shuru hota hai) / **Not received** (note zaroori, client ko jata hai). `components/payments/payments-page.tsx`.
       - PM: menu mein **My projects** `/projects` (sirf us ke projects) → wahi chat `/leads/[id]`; panel **Scope** (`project_scope`: confirm shuda brief, kya banana hai miqdar ke saath, delivery, free revisions, formats, references; price nahi). PM ko sirf project ke messages.
       - Salesperson: project shuru hone ke baad chat ki jagah "project ab PM ke paas hai" + Leads par wapas.
       - Sale Lead/Owner: chat poori; Quote tab mein accept ke baad order ki halat (stepper, AC code, advance, not-found note).
       - Owner dashboard: **"New projects need a PM"** (sirf jab ek se zyada PM hon aur project bina PM ho): PM chunein → `assign_pm`.
       - Chat cards: quote_accepted, advance_sent, advance_received, advance_rejected (note), project_started, pm_joined (line across: "Usman (PM) joined. Sales has left this chat."). Staff stepper ka aakhri qadam ab "Project started".
       - Global: disabled buttons ab halke (opacity 0.5) dikhte hain (pehle chalu jaise lagte the).
       - **Owner ka faisla (4 Dec subah):** Owner ka "PM chunein" card fazool. **PM khud mile:** project shuru hote hi sab se kam chalu projects wale PM ko (barabar ho to jis ko sab se pehle mila tha, bari-bari; chhutti/band PM chhod kar). "Pehle jo pick kare" NAHI. Owner sirf ikhtiyari reassign. Task 7 ke baad load = deadlines/ghante. Abhi code/DB nahi badla (agli tabdeeliyon ke saath, online se pehle poochna).
       - **Payment tareeqe (owner, 4 Dec subah):** Owner Settings > Payments mein tareeqon ki list (on/off, "+ Add method"): Bank (title, bank Pakistan ke banks/wallets ki search list se, IBAN), Wallet (JazzCash, Easypaisa: naam, number), Payoneer (receiving account/email); har ek ke saath **QR image** upload. Owner abhi lete hain: JazzCash, Easypaisa, Allied Bank, Meezan Bank, Payoneer. Saada QR auto NAHI (screenshot + Accountant check rehta hai). **Baad mein gateway** (bahar: Payoneer Checkout; Pakistan: PayFast/Safepay; card, Google Pay, wallet, Raast QR): "Pay now", gateway khud batata hai → advance auto received → project + PM auto. API keys server secret mein, settings mein sirf "Connected" + on/off. Card "subscription jaisa" rakhna hai. Client ke liye "checking" text: kuch ghanton mein, confirm par message; der ho to Accountant list mein laal + Owner ko khabar. Client ko **receipt** (view + PDF: receipt no., raqam, tareekh, AC code, baqi raqam) aur apna screenshot hamesha. Accountant Payments page: poori chaurai table + tabs (To check / Received / Not received) + search + right panel. PM panel: Progress (milestones, task 7) + Scope; payment PM ko nahi (DB pehle se rokta hai).
       - **Do price lists, PKR / USD (owner, 4 Dec; migration `20261204150000_price_lists.sql` online lag gayi, online test 36/36 PASS, test data nahi bacha; `client_regions` par policy jaan bujh kar nahi, sirf functions se):** Pakistan ke clients ko sasti PKR list, baqi sab ko USD. Owner Settings > Rates mein toggle "Pakistan · PKR | Abroad · USD" (Leads jaisa), dono list khud bharta hai; PKR row khali = woh service Pakistani client ko nahi dikhti (peela note). **Region bilkul auto, koi chunta/approve nahi karta:** Cloudflare network mulk + company (data center/VPN), browser time zone + zubaan, phone +92 (`region_guess` DB mein). Sab Pakistan = PKR; shak ya VPN = khud USD (studio ka nuksan kabhi nahi). Nishaniyan staff ko NAHI dikhtin (owner: "ajeeb aur lamba"); sirf save hoti hain Owner metrics ke liye (clients kahan se). Pehla quote bhejte hi region client ke account par lock (`client_regions`). Quote tab ke upar "Price list" chip: Salesperson **"Ask for Pakistan rates"** (wajah zaroori, maslan Pakistani bahar rehta hai aur ziddi hai) → Sale Lead "Needs me" mein "Rate request" → Approve (lead PKR) ya Decline (wajah Salesperson ko dikhti). Sale Lead/Owner seedha "Change" bhi kar sakte hain. Order ban jaye to nahi badalta. **Payment par:** client ka network bhi save; PKR payment bahar ke network/VPN se aaye to Accountant ki list mein khud peela "Sent from a network in …" aur "Paid from abroad" sawal khula; dabane par client ke agle quotes USD. Card gateway aaye to card ka mulk (BIN) check karenge. MaxMind/Stripe Radar abhi nahi (paid / Pakistan mein nahi). pgTAP 09 (36) PASS.
       - **Payments page filters (4 Dec):** toolbar ek row: List | One by one "Payments" title + toggle (title sirf wide screen par, Leads board jaisa), daayein search (phone par search alag row); intro line Leads ke "Sorted by" note jaisi tabs/chips ke neeche. Tabs ke neeche chips: All + tareeqe (count ke saath, Users page jaisa chip), To check par **Only late**, Received/Not received par **Checked** date filter (Any time / Today / 7 / 30 din). Table ke headers (Client, Method, Amount) click par sort: A-Z, Z-A, normal.
       - **Payments v2 faisle (owner, 4 Dec subah, design abhi update hona hai):**
         - Proof: client **TID** likhe (zaroori, tez); screenshot ikhtiyari; desktop par "phone se bhejein" QR (bina login, sirf is order ke liye, 30 min). Phone na ho to IBAN/number + copy.
         - **Auto verify:** Meezan aur Allied ki **email alerts** (owner ko aati hain) ek khaas inbound email par forward; app TID + raqam match kare to advance khud Received (sirf asal bank domain, DKIM). Pakistani clients ko pehla option **Raast / bank transfer (foran confirm)** (JazzCash/Easypaisa se bhi Raast se IBAN par); wallet number/QR doosra option (TID + Accountant). Gateway (ek aggregator PayFast/Safepay) aakhir mein.
         - Advance ke baad Order tab mein **poori invoice** + sirf "Download PDF".
         - **Region pricing:** Rates mein **do price lists: PKR (Pakistan) aur USD (bahar)**. Region client profile se **khud** (Salesperson nahi badalta; khaas surat mein sirf Sale Lead). PKR quote par sirf Pakistani tareeqe. Live dollar rate sirf reports ke liye. VPN se IP par bharosa nahi.
         - Check ka waqt: wada nahi; app asal average dikhaye ("aam tor par 2 ghante") + kaam ke ghante (settings mein kaam ke ghante/din), bahar ho to "subah 10 baje confirm".
         - Accountant: Check mode (ek waqt mein ek, auto next, R/N) aur List mode (row mein ✓/✗) dono design mein, toggle; owner dekh kar chunega.
         - PM milestones: revision par list barhti hai (Client review → ↻ Revision 1 free → Client review); free khatam to paid revision (fixed rule se raqam, client Pay now; PM ko raqam nahi). Task 7.
       - **Design 13c/13d approved (4 Dec subah):** PKR quote par tareeqe: Raast/bank (⚡ auto), JazzCash, Easypaisa, aur gateway ke baad card/Google Pay (PKR). **Payoneer sirf USD quote par** (PKR par nahi: sasta rate chor-darwaza). Gateway par PKR quote + bahar ka card → Sale Lead ko alert. Card option gateway judne tak **chhupa** (koi "coming soon" nahi). Accountant **default List mode** (Method/TID/Amount ✓/✗ ke saath, bulk tick, mobile cards angoothe ke paas); Check mode toggle (ek screen mein fit, R/N, auto next). Columns rearrange nahi.
       - **Payments v2 bana (4 Dec subah, local; DB migration `20261204120000_payment_methods.sql` **online lag gayi 4 Dec** (owner ki ijazat; online tests rollback mein: 08 = 19/19, 07 = 33/33 PASS; test data nahi bacha; invoice counter 1 par reset; payment tareeqe online abhi khaali: Owner Settings > Payments se add karein)):** `payment_methods` (bank/wallet/payoneer/other, PKR/USD, auto_confirm, QR bucket `payment-qr`, on/off), `studio_bank` hata diya; kaam ke ghante studio_numbers mein (work_start_hour/work_end_hour/work_days mask); orders.currency + invoice_no (INV-YYYY-0001, start par); order_payments.method_id + **tid** (zaroori, saaf, ek TID do orders par nahi), screenshot ikhtiyari (`attach_proof` baad mein); `submit_advance(order, method, tid, path)`; `payments_list(status)` (To check/Received/Not received); **PM khud: sab se kam chalu projects, barabar ho to jis ko sab se pehle mila**; order_status mein methods (currency ke hisab, auto pehle), hours + asal average check waqt, invoice. pgTAP 08 (19) + 07 update, sab PASS.
         - UI: Settings > Payments (tareeqon ki list, switch, edit, "Add method" qisam + Pakistan ke banks/wallets search `lib/pk-providers.ts`, IBAN check, auto tick, QR upload; kaam ke ghante/din). Client Order tab: tareeqe speed badge ke saath (⚡ khud minton mein / kaam ke ghanton mein · aam tor par X), QR + number + reference copy, **TID** zaroori, screenshot ikhtiyari; "checking" text (auto: bank se check; warna ghante ke andar/bahar); started par **poori invoice** + Download PDF (`/invoice/[id]` print page). Accountant `/payments`: tabs + search, **List mode default** (Method/TID/Amount ✓/✗ ke saath, bulk "Mark received", mobile cards), Check mode (ek screen, R/N, ← →). Owner dashboard ka "PM chunein" card hata diya.
         - Baqi: online migration (poochna), region PKR/USD price lists (quote currency abhi USD default), "phone se bhejein", bank email alerts auto-match, gateway.
       - **Poore system ka usool (owner):** jo kaam system khud kar sakta hai woh auto ho; koi insaan beech mein rukawat na bane; friction kam se kam.
       - Baqi: asal accounts se online test (upload, Accountant, PM), "Send to sales" (PM se naya order, DB function chahiye), notifications (Sale Lead ko khabar), brief mein reference images/videos upload, Leads Won tab mein project status line.
   - [ ] 6b-4 "New lead" form, lead source, invite link
   - [ ] 6b-5 Sale Lead team page: scorecard, targets, leads baantna, chat mein shamil, Lost review
   - [ ] 6b-6 Reports: sources, lost reasons, pipeline
7. [ ] PM -> Artist -> tasks -> reviews -> help request
   - Owner faisle (3 Dec): har task ka timer (task aur project ka time), artist ke roz ke target hours. Overtime hours bank mein (max 10 ghante, Owner badal sake), mahine ke end par expire; expire se pehle mahine ke target ki kami poori karein. Overtime ke paise ya bank: higher authority har artist ke liye tay kare. Timer data se baad mein production time aur "busy until" khud niklenge. Khayal: timer khula na reh jaye (auto stop), din ke target se zyada overtime PM approve kare, capacity mein sirf target hours.
8. [ ] Chat, files, notifications
9. [ ] Final payment, delivery, refund, rating
10. [ ] Phase 2 se 5 (plan dekho)

## Agli chat ke liye (4 Dec)
- **Services + package discount (design 4 Dec, mock `ui-shots/services-mock2.png`, approval ka intezar):** Owner Settings → Rates mein service add/edit (side panel), Hide, Delete (sirf tab jab koi khula lead/quote/project na ho; warna warning + Hide). Package steps (qty+ → %), har step alag pill, quote mein khud lagta hai bina approval, Minimum se neeche nahi. Panel mein kaam ke ghante × studio cost per hour se kharcha aur Minimum par profit; 1 USD = Rs X Owner likhe (baad mein Accountant ke kharchon se).
- **Yaad rakhna (owner, 4 Dec):** client chat mein feedback ke chhote popups (jaise Claude chat mein aate hain), taake Sale Lead ko pata ho kaunsa client acha ya bura experience le raha hai.
- **Rates: ek Price + Minimum (4 Dec, owner ka faisla).** "To" hata diya. Settings mein sirf Price aur Minimum; client ko "Starting price Rs X", Leads par "from X". Database nahi badla: `price_high` column rehta hai, app usay Price ke barabar bhejti hai aur dikhati nahi (purani value bhi koi asar nahi).
- Branch `claude/6b-2-quote` → `main` merge (owner ne kaha, 4 Dec). `main` khud Cloudflare par deploy hota hai. Is session mein Cloudflare token nahi, `npm run cf:deploy` nahi chalta.
- Owner ke kaam: Settings → Rates → Pakistan · PKR bharna; Settings → Payments mein methods daalna (online abhi khali).
- **Finance idea (baad mein, jab data aa jaye):** kharche (salary, bills, rent, software) **Accountant** daale; Owner ko sirf khulasa: mahine ki aamdani (Received payments se khud) − kharcha = profit, margin %, aur kitna discount safe hai. PKR+USD ke liye exchange rate chahiye. Baad mein har project ka profit (artist ghante × rate). Abhi shuru nahi, owner ne kaha data aane do.
- Roadmap baqi: asli accounts se online test (upload/Accountant/PM), notifications, brief reference images, phone QR upload, Leads Won tab status + PM "New order"/"Send to sales", task 7 PM milestones/revisions.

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

## Login (4c)
- Pehli dafa / config badle to: `npm run db:stop`, `npm run db:start`, `npm run db:env` (`.env.local` khud banti hai), phir `npm run dev`.
- Local emails asal inbox mein nahi jate: http://localhost:54324 par dikhte hain.
- App http://localhost:3000 par hi kholein (email links isi address par jate hain).
- Code: `src/proxy.ts` (session refresh), `src/lib/supabase`, `src/app/(app)/layout.tsx` (server par check), `src/app/auth` (confirm, reset), email templates `supabase/templates`.
- Task 5 mein check: Next 16 `proxy.ts` Cloudflare adapter par chalta hai ya nahi.

## Roles (4d)
- `src/lib/roles.ts` (role list, default role), `navigation.ts` (har role ka menu), `components/role-setup.tsx` aur `shell/role-switcher.tsx`, `components/users/`.
- User list (email ke saath) database function `admin_list_users`, sirf active role Owner/Admin. `components/users/access-table.tsx` `docs/role-permissions.md` ka khulasa hai: permissions badlein to yahan bhi.

- Chalte session mein band account ya badle roles: `components/access-guard.tsx` har page change, tab par wapsi aur har 30 second par check karta hai. Nayi data tables par RLS mein `is_enabled()` / active role lazmi (asal hifazat wahi hai).

## Profile (1-2 Dec)
- `/profile` (menu mein "My profile"): Profile tab (naam, phone, address, city, country; Edit se badlein) aur Security tab (naya email confirm link se, password confirm ke saath).
- Users panel mein Details + Edit (Owner/Admin). Phone/address table `profile_details`: khud, Owner, Admin aur HR (active role) parh sakte hain; likhna sirf `save_profile_details` se.
- Email badalne mein `double_confirm_changes: false` (sirf naya email confirm hota hai). Config badla hai: `npm run db:stop`, `db:start`.
- **Baqi:** photo upload (private Storage bucket, JPG/PNG 2 MB; abhi initials), "Poori profile" page projects ke saath.

## Database
`npm run db:update` nayi migrations lagata hai (data rehta hai). `npm run db:test` RLS tests. Docker na ho (Linux): `bash scripts/db-test/run.sh` (sirf stand-in, asal check db:test).
Pehla Owner: account banne ke baad Studio SQL editor mein `select app_private.bootstrap_owner('email');` (sirf pehli dafa).
Browser tables sirf parhta hai; role/status sirf functions `set_active_role`, `admin_set_user_roles`, `admin_set_user_status` se badalte hain. Nayi table: grant + RLS + test lazmi.

## Leads aur brief (task 6a)
- Browser sirf parhta hai. Brief `create_brief` se banta hai (sirf active role Client): lead + brief + history, estimate, auto assignment (sab se kam open leads wala active Salesperson, barabar ho to jo sab se der se lead ka intezar kar raha ho; koi nahi to unassigned). Wohi brief 5 minute mein dobara bhejna refuse.
- Lead kaun dekhe: uska client, assigned Salesperson, har Sale Lead (active role ke hisab se). Artist, PM, Accountant, HR, Admin, Owner nahi. Rates sirf staff (Salesperson, Sale Lead, Admin, Owner). Lead history sirf Salesperson/Sale Lead.
- Estimate sirf andaza: "second" services rate x seconds x characters, "each" services rate x scenes. Formula aur rates baad mein owner ke saath final.

## Local setup note
Owner ke PC par `git pull` ruke kyunke `package-lock.json` badli hai: `git restore package-lock.json`. Pull ke baad `npm ci` chalayen (lock file nahi badalta).
Node 24, Git aur Docker Desktop owner ke PC par hain. Local Supabase se pehle Docker engine start karna hai (28 Nov ko reachable nahi tha).

## Naye AI ke liye message
> Repo: https://github.com/aza111222/Artsome-Creations . PROJECT.md parho aur agla adhoora task karo.

## Cloudflare (task 5)
- Adapter: OpenNext `@opennextjs/cloudflare` (Cloudflare vinext ko naye apps ke liye recommend karta hai, hum OpenNext par hain). Files: `open-next.config.ts`, `wrangler.jsonc`. Scripts: `npm run cf:build`, `cf:preview`, `cf:deploy`.
- Cloud mein check (2 Dec): build theek; Worker size 1.6 MB gzip (free hadd 3 MiB); `wrangler dev` (asli Workers runtime) mein `/login` 200 aur bina session `/dashboard` -> `/login` redirect, yani `proxy.ts` chalta hai. `proxy.ts` ka Node middleware support OpenNext mein **experimental** hai.
- Baqi: asli deploy (Cloudflare dashboard se GitHub repo jodna) aur CPU time napna (free plan 10 ms). Asli login ke liye Supabase **cloud** project chahiye (env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; migrations `supabase db push` se).
- **Deploy ho gaya (2 Dec):** https://artsome-creations.artandsaieen.workers.dev (Workers Builds, GitHub `main` se auto-update). Build command `npx opennextjs-cloudflare build`, deploy command `npx wrangler deploy`. Login page online khula, worker startup 31 ms. Abhi dummy Supabase env, is liye login par "Could not reach the server" aata hai.
- Owner ke Chrome mein link nahi khulta tha (ERR_CONNECTION_RESET), Edge mein khulta hai: masla Chrome side ka, Cloudflare ya code ka nahi. `workers.dev` address mein pehle `workers_dev` band tha, dashboard se on kiya; ab `wrangler.jsonc` mein `workers_dev: true`.
- Agla: Supabase cloud project (free), env vars Cloudflare mein, `supabase db push`, phir asli login + CPU time (free hadd 10 ms).

### Cloudflare/Supabase online natije (2 Dec)
- Supabase **cloud** project `artsome-creations` (ref `fwedoiyctkvntfgdagaf`, Mumbai, free) bana; 3 migrations Supabase connector se lagin (`apply_migration`); security advisors saaf. Owner: `artandsaieen@gmail.com` (`bootstrap_owner` se). Cloudflare Build variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (galat value par site 500 deti thi; ab `config.ts` galat URL ko "not configured" maanta hai).
- Online mein abhi **Confirm email OFF** (trial). **Launch se pehle:** custom SMTP (free Supabase custom email templates SMTP ke baghair nahi deta), templates `supabase/templates/` se, Confirm email ON, Site URL/Redirect URLs domain par.
- Naye migrations ab connector se online lagenge; local `supabase/migrations/` mein bhi file zaroor rakhein (do jagah ek jaisa).
- CPU: 93 requests, errors 0, median 10.53 ms, ausat 13 ms. Phase 1 ke end par dobara napna. Launch se pehle faisla: Workers Paid vs apna VPS (Paid tarjeeh: server sambhalna nahi), domain lena.
- `workers.dev` Pakistan mein Chrome par rukta hai (ERR_CONNECTION_RESET/QUIC), Edge dusri koshish par khulta hai. Custom domain par dobara check karna (pakka nahi ke theek ho). Motion HQ `pages.dev` par theek chalta hai.
