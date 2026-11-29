# Role permissions

Har login session ka ek active role hoga. Role switcher UI ke saath database access bhi badlega. Access ke liye active role, assigned role, enabled account aur record membership ya ownership sab relevant honge. Har role ko neeche di hui ijazat hi milegi.

| Role | Dekh sakta hai | Kar sakta hai |
| --- | --- | --- |
| Client | Apne projects, client-facing timeline, apne quotes, agreements, payments, documents, approved previews aur release ke baad final files. Sirf apni client chat. | Brief dena, quote accept/counter, agreement e-accept, payment proof submit, client review par approve/revision, rating aur portfolio consent. |
| Salesperson | Apne leads, targets aur apni commission. Handoff ke baad assigned project ka sirf status aur uski client chat. Budget, quote, project deadline details, payment records aur approval data post-handoff project access mein shamil nahi. | Lead aur follow-up manage, invite/reissue, Sale Lead ko handoff. Handoff ke baad client chat read/send. Project edit, deadline change, quote action aur approvals band. |
| Sale Lead | Assigned projects, related client-facing data, quote aur payment status. | Quote/counter, deadline aur free revisions set, extra revisions decide, PM handoff, review forward, task unlock, extension approve, hold/cancel aur refund request. |
| PM | Assigned projects, required delivery details, artist skills/workload, availability, leave status aur deadline risk. Phase 4 screenshots supervised staff ke liye proposed scope mein. | Main artist assign/reassign, PM review, task unlock, deadline request aage bhejna. Staff chat mein assigned access. |
| Artist | Assigned projects aur tasks, allowed versions/assets, apna time aur apne screenshots. Helper ko project task list dikhe, assigned task editable aur baqi locked. | Main artist task banaye, Start/Pause, version submit, deadline request aur direct help request bheje. Helper accept/reject aur assigned work submit kare. Main artist helper ka kaam check kare. |
| Accountant | Assigned finance queue, bank/PayPal proof, invoices/receipts, payment, refund, expense/profit aur payroll ke authorized records. | Payment approve/reject, invoices/receipts, reminders, approved refund process. Phase 2 salary data process aur payslips banaye. |
| HR | Phase 2 staff, attendance, leave, payroll, performance aur hiring ka authorized data. Phase 4 staff screenshots. | Leave approve, salary prepare, payslip aur letter banaye, hiring process manage kare. Job offer Owner approval ke baad issue kare. |
| Admin | Phase 1 users/roles. Phase 2 bills, petty cash, stock, repairs, vendor aur tool-access records. | Users create/disable, allowed roles manage, Admin operations aur accountant ke liye bills/expense records submit. |
| Owner | Phase 1 users/roles aur refund review. Phase 2 cash/profit, approvals, expenses aur draws. Phase 4 staff screenshots. | Users create/disable, roles manage, refunds approve/reject. Phase 2 large expenses, salaries aur hiring approve, threshold edit aur draws record. |

## Shared aur sensitive access

- Client chat mein client, assigned Salesperson aur Sale Lead hon. Team chat alag ho aur authorized staff tak rahe. Handoff se Salesperson ki thread membership retain ho. Handoff ke baad status query sirf us Salesperson ke liye allowed status fields de. Client chat ke attachments aur embedded cards us role ko hidden quote, budget, approvals, project files ya deadline change ka access na dein. Client ki manually likhi chat text original rahe.
- Artists ko project budget, client contact details, doosre artists ki salary aur individual time entries ka access na mile. PM ko assignment ke liye availability aur workload summary mile. Other pay data payroll ki authorized roles tak ho. Published payslip employee ko sirf apni mile.
- Announcements sirf Owner, HR, Admin aur Accountant bana saken. Audience RLS se restrict ho. Notifications, file comments, version comparisons, calendar, activity, search aur report exports apne source record ki ijazat inherit karein.
- Screenshots Phase 4 mein employee ko apne aur HR, PM, Owner ko authorized scope mein milen. Proposed PM access supervision/project assignment se tied ho. Random capture sirf active timer par aur visible notice ke saath.
- Owner ka business role bhi application policies follow kare. Proposed account control mein Admin apna ya kisi aur ka Owner role grant/revoke na kar sake, aur aakhri active Owner disable na ho.

## Supabase enforcement

- Public client se istemal honay wali tables, views, RPCs aur Storage par explicit grants aur RLS lagayen. Budget/contact/payment proof ko separate restricted tables mein rakhein. Views caller ki permissions respect karein. Role selection browser input ya editable user metadata se trust na ho.
- Database current Auth session ki `session_roles` row se active role verify kare. Switch operation server/database assigned role validate kare aur purana role revision invalidate kare. Switch ke waqt old-role requests aur channel updates ignore hon, cache clear ho aur sessions current role ke mutabiq subscriptions refresh karein. Realtime mein private authorization lagayen. Event mein sensitive payload ki jagah change signal bhejein. Fresh read RLS ke through ho.
- Private file access issue karne se pehle current user, role, scope aur payment gate check ho. Pehle se issued signed URLs expiry tak use ho sakte hain. Sensitive documents ke liye short expiry ya authenticated download route use ho. Drive share permissions bhi app rules ke mutabiq manage hon.
- UI, direct REST/RPC, search, export, Storage aur Realtime tests mein do clients, do artists, post-handoff Salesperson aur multiple-role sessions cover hon. Role switch, disabled account aur revoked membership ke baad old context se data access deny ho. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization)
