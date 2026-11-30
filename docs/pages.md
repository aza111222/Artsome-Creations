# Pages list

Yeh proposed pages aur sections hain. Form, drawer ya tab ho sakne wali cheez uske parent page mein di gayi hai.

| Phase | Role ya area | Pages aur main sections |
| --- | --- | --- |
| 1 | Public access | Sign in, client sign up aur email verify, invite accept, password reset, Google callback, expired invite aur access denied. |
| 1 | Shared app | Role dashboard, profile/settings, theme/language, notifications, role-specific calendar, search aur activity. Projects aur Messages mein sidebar rail + searchable list. Chat/project room mein collapsible details panel aur mobile par list se detail navigation. |
| 1 | Client | Dashboard, My Projects, New Brief, Project Room (progress, quote/counter, agreement, task approvals/revisions, files aur version compare), Messages, Payments (proof, invoices/receipts), Final Delivery aur Rating. |
| 1 | Salesperson | Dashboard, Lead Pipeline, Lead Detail (follow-up, invite/reissue, handoff, client pass), Invite Links (status, expiry, reissue/revoke), Project Status, Client Messages, Targets aur Commission. Handoff ke baad Project Status aur Messages apne alag screens mein rahen. |
| 1 | Sale Lead | Dashboard, Handoff Queue, Leads (unassigned list, reassign), Project Room (quote/counter, agreement status, deadline, revisions, review aur hold/cancel), Client Messages, Payment Status aur Refund Request. |
| 1 | PM | Dashboard, Assignment Queue, Artist Workload Calendar, Kanban, Project Room (reviews, deadline requests, reassignment aur task unlock), Staff Messages. |
| 1 | Artist | Dashboard, My Projects, Task Detail (Start/Pause, version upload, media comments, help), Help Inbox, Asset Library aur Staff Messages. |
| 1 | Sab staff | Staff Messages (har staff role ke liye). |
| 1 | Accountant | Dashboard, Payment Review, Invoices/Receipts preview aur PDF, Payment Reminders, Refund Processing aur project receipts/profit ka available data. |
| 1 | Admin, Owner | Basic Users, Roles aur Business Settings (commission, lead, reminders) dono ke liye. Owner ke liye Refund Approvals. |
| 2 | HR | Dashboard, Employees, Attendance, Leave, Pay Setup, Payroll/Payslips, Performance, Hiring (jobs, applicants, interviews), Letters aur Job Offers. |
| 2 | Admin, Accountant, Owner | Admin ke Bills, Petty Cash, Stock, Repairs, Tools aur Vendors. Accountant ke Expenses, Payroll inputs, Commission, Profit aur Reports. Owner ke Cash/Profit, Draws, Approval Inbox aur Settings. |
| 2 | Public access | Job openings aur apply form (CV upload). |
| 2 | Shared | Announcements list/detail aur allowed users ke liye composer. Daily reports aur work summary (preview aur PDF). Employee ka apna payslip/download. |
| 3 | Public website | Landing (animated hero, showreel, services, reviews, team, order/quote form), Portfolio list/detail. Consented work ki publish control staff area mein. |
| 4 | Desktop aur integrations | Desktop Timer, idle aur screenshot notice, apne screenshots. Authorized reviewer ke liye screenshot review. Staff mein Discord/WhatsApp Settings, Share Brief aur Import Review. |
| 5 | AI aur tools | Artist Tools (background remover, storyboard, colors, emote resizing, convert/compress), Client Brief Help, Sales Outreach Drafts, Accountant Receipt Review, Owner Weekly Summary, aur allowed role screens par summaries, task suggestions aur message drafts. |

**Design rules** — Har role ke dashboard par full sidebar (icon + label); list wale sections mein icon rail + searchable second sidebar. Client portal aur landing mobile-first. Team dashboards desktop-first aur mobile compatible. Theme system preference aur manual toggle support kare. Full sidebar mein theme wala logo, collapsed rail mein `bear-icon`. Prompt ke color tokens aur Outfit + Hanken Grotesk use hon. `frontend-design` dashboard ke liye, `design-taste-frontend` aur GSAP sirf landing ke liye, Motion app ki micro-interactions ke liye. Landing aur loader ke liye logo video ko motion reference rakhein. Reduced-motion on ho to static ya short fade version ho. English/Roman Urdu preference save ho. User ka likha text original language mein rahe aur official documents English mein hon.
