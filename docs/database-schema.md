# Database schema

Yeh Supabase Postgres ka proposed schema hai. Table names review ke liye hain. Access rules [role permissions](role-permissions.md) mein hain.

## Buniyadi data rules

- Supabase `auth.users` identity ka source hai. App profiles us user ID se linked honge. Records UUID, timestamps UTC, aur business reports configurable studio timezone mein. Proposed default `Asia/Karachi` hai.
- USD client payments aur PKR salaries integer minor units mein save hon. Currency har money record par required ho. USD aur PKR ko jorne se pehle approved FX rate, source aur date record hon. Owner draws expense aur profit se alag ledger mein hon.
- Business history mein actor, active role aur timestamp save ho. Accounts disable honge aur historical records apna owner/actor retain karenge. Sensitive payload aur file URLs audit events mein copy na hon.
- Mutable project/task rows ke saath append-only version aur event records hon. Foreign keys, unique keys aur state transitions database mein enforce hon. Member, status, due date aur unread queries ke liye indexes actual query aur RLS filters ke mutabiq hon.

## Phase 1

| Tables | Fields aur rishtay |
| --- | --- |
| `profiles`, `user_preferences`, `departments` | User ki identity reference, display name, active/disabled aur department. Preferences mein locale, theme aur panel visibility. Sensitive contact data alag. |
| `roles`, `user_roles`, `session_roles` | Role catalog, assigned roles aur har Auth session ka ek active role. Switch par active role aur revision update ho. Har protected operation current session, membership aur account status dobara check kare. |
| `leads`, `lead_followups`, `sales_targets`, `client_invites` | Salesperson ownership, lead stage, follow-up, target. Invite mein token hash, expiry, recipient, issuer aur redeemed/revoked time. Naya invite purana pending invite revoke kare. |
| `projects`, `project_members`, `project_briefs`, `project_contacts`, `project_budgets`, `project_events` | Project ka client, current status aur members. Brief ka service, description, references, size/output aur requested deadline. Contacts aur budget (brief ka budget range bhi `project_budgets` mein) restricted records hon, Artist ko nazar na aayen. Project event mein handoff, hold, cancel, assignment aur task unlock ka record. |
| `quotes`, `quote_versions`, `usage_agreements`, `agreement_acceptances` | Versioned USD quote/counter, deadline aur free-revision limit. Client ki acceptance current quote aur agreement ke exact version se linked ho. |
| `payment_installments`, `payment_submissions`, `payment_reviews`, `commission_entries` | Accepted quote se advance/final due, PayPal/bank proof aur transaction reference, Accountant ka decision aur reason. Ek installment ek baar approve ho. Advance confirm ho to Salesperson commission accrual ek baar record ho. `commission_entries` mein salesperson, us waqt ka rate (pehla/repeat), raqam, status (`due`/`paid`), paid date aur payment reference. |
| `refund_requests`, `invoices`, `receipts` | Refund mein proposed amount/reason, work-start snapshot, Owner decision aur Accountant processing proof. Invoice/receipt mein immutable document number, totals aur approved payment ka reference. |
| `client_ownership`, `project_sales_assignments`, `salesperson_status` | Client ka maalik Salesperson aur history. Temporary pass sirf ek project par, permanent pass ownership badle. Available/chutti status, open lead count aur aakhri lead milne ka waqt auto assignment ke liye. |
| `business_settings` | Commission rates (10% pehla, 5% repeat), lead response alert (24h), reminders (24h/72h). Sirf Owner/Admin badlen, har badlaav audit ho. |
| `artist_profiles`, `artist_skills`, `artist_availability`, `project_assignments` | Artist ki skills aur availability/workload info. Ek project ka ek active main artist. Artist ko multiple active projects mil sakte hain aur main assignment ki reject state nahi hogi. Reassignment purane records retain kare. Phase 2 ki approved leave availability mein reflect ho. |
| `tasks`, `task_dependencies`, `task_submissions`, `task_reviews`, `deadline_requests` | Task order, lock/unlock, submitted version, PM → Sale Lead → Client review aur revision ka record. Deadline request Artist se PM aur Sale Lead tak tracked ho. Client revision par task wapas Artist ko khule (PM aur Sale Lead ko notification), naya version dobara PM → Sale Lead → Client. |
| `help_requests`, `time_entries` | Requesting main artist, target helper, task, accept/reject aur main artist review. Request banne par assigned PM ko notification. Task time ka actual owner, start/stop aur duration. Proposed rule mein user ka ek active timer ho. |
| `conversations`, `conversation_members`, `messages`, `conversation_reads` | Client aur staff threads distinct hon. Membership project role aur handoff history se linked ho. Messages mein sender, active role aur optional chat attachment. Read marker user/thread ke hisab se ho. |
| `files`, `file_versions`, `file_comments`, `asset_library_items`, `deliveries` | File ka access scope, version, private Storage path ya restricted Drive reference. Comments mein image position ya video timestamp. Deliveries final release event se linked hon. |
| `project_ratings`, `portfolio_consents` | Completed project par client rating aur portfolio consent. Public publish Phase 3 mein consent verify karne ke baad. |
| `notifications`, `notification_deliveries`, `calendar_events`, `audit_events` | In-app read status, email queue/retry aur unique delivery key. Calendar aur audit items apne source record ki visibility follow karein. Search bhi usi authorized data ko query kare. |

## Later phases

| Phase | Tables aur data |
| --- | --- |
| 2 | `attendance_entries`, `leave_requests`, `performance_reviews`, `pay_rates`, `pay_runs`, `pay_items`, `payslips`, `job_posts`, `applications`, `interviews`, `hiring_approvals`, `document_templates`, `employee_documents`. Salary modes monthly, hourly aur per project. Approval aur document versions preserve hon. |
| 2 | `vendors`, `bills`, `expenses`, `expense_approvals`, `petty_cash_entries`, `stock_items`, `stock_movements`, `repair_requests`, `tool_access_grants`, `owner_draws`, `fx_rates`, `owner_settings`. Bara kharcha Owner threshold se route ho. Reports access-scoped queries se niklein. |
| 2 | `announcements`, `announcement_recipients`, `announcement_reads`. Sab staff, department ya selected log ki audience. Proposed default publish ke waqt audience save karna hai. |
| 3 | `portfolio_entries`, `portfolio_media`, `landing_content`. Publish ke waqt consent check ho. Order/quote form existing `leads` mein entry banaye. |
| 4 | `desktop_devices`, `idle_events`, `timer_screenshots`, `integration_connections`, `integration_deliveries`, `brief_import_drafts`, `brief_share_links`. Screenshot active timer se linked ho. Inbound draft user review ke baad brief bane. Private integration secrets server par rahen. |
| 5 | `tool_jobs`, `ai_provider_settings`, `ai_job_audit`. Raw sensitive prompts ko logging se bachayein. Server-side provider keys aur receipt extraction ka human confirmation. |

## Database checks

- Invite expiry/redeem, quote acceptance, handoff, payment approval, refund decision, task review aur final release controlled database transactions se hon. Retry ya double-click par duplicate commission, final release, receipt ya email event na bane.
- Quote accept, agreement accept aur 50% advance approve hone ke baad hi PM handoff. Client review usi version par ho jo PM aur Sale Lead ne pass ki. Final payment due tab ho jab saare required tasks approve hon. Final download Accountant ke approved final payment aur released file membership dono se gate ho.
- Watermarked preview ka object final file se alag ho. Private Storage links short-lived hon. Final Drive files payment tak restricted hon. Release par named recipients ko Drive access mile. Source files aur customer delivery folders ki sharing independently verify ho.
