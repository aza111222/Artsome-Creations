# Handoff Note

### 1. Jo faisle ho chuke hain (Decisions Made)
- **Studio Rs/Ghanta Formula:** 
  - Kul Kharcha = Mahana kharche + Sab ki tankhwah (PM, Sales, HR, Safai wala sab samait).
  - Studio ke ghante = Sirf Artists ke kaam ke ghante (8 ghante roz, 1 ghanta break nikaal kar = 208 ghante mahina).
  - Formula: `Kul Kharcha ÷ Artists ke kul kaam ke ghante` (maslan Rs 779/ghanta). Break ka paisa poora chukaya jata hai lekin kaam ke ghanton par baant diya jata hai.
- **Freelancers & Project-based:**
  - Fixed price order ke kharche mein seedhi judegi. Studio ka overhead hissa (PM/Sales/Kiraya maslan Rs 503/ghanta) service steps ke ghanton par khud apply hoga.
- **Shift vs Office Hours:**
  - Office hours (khulne/band hone ka waqt) aur employee shift (e.g. 9 ghante shift, 1 break) alag alag hain.
- **Services PKR to USD:**
  - PKR badalney par USD khud update hota hai `(PKR + 50%) ÷ Exchange Rate`.
  - Haath se badla hua USD light grey row mein dikhta hai. Minimum price kharche se kam hone par orange highlight aur tooltip dikhta hai.
- **Sales Commission & PM View (Aage ke liye):**
  - Sales commission target se upar wali sales par milega. Basic salary guaranteed rahegi.
  - PM ko artists ki tankhwah/rate nahi dikhega; sirf unki raftaar (hours), fursat (availability), aur "Behtar choice" ka recommendation dikhega.

---

### 2. Ab tak ka kaam (Work Done So Far)
- **PR #37, #38:** Frame "Version D", Studio settings sub-menu, computer Supabase-style menu, phone menu sheet.
- **PR #39:** Kharcha (Expenses) section & Team management UI + online Supabase DB tables (`studio_expenses`, `team_costs`) aur Rs/ghanta function.
- **PR #40, #41:** Monthly working hours calculation line ("8 ghante roz × 6 din × 52 hafte ÷ 12 mahine = 208 ghante") aur "Alag shift" option.
- **PR #42:** Office opening/closing hours and shift decoupling, totals under lists, fallback office-hour cost calculation.
- **PR #43, #44:** Service PKR->USD auto-sync, manual USD override visual indicator (grey row), minimum price cost check (orange indicator).
- **Service Steps Design Mock:** Service sheet ke andar Work Steps ka mock ready hai (Rigged, Frame-by-frame, Emotes ke liye).

---

### 3. Abhi kya baqi hai & Agle steps (Pending & Next Steps)
1. **Service Steps Review & Implementation (Task 2):**
   - Service Steps design (Step | Ghante | Kis par: Har order / Har character / Har background / Har item / Har drawing / N second) ka review aur final approval.
   - Service steps DB schema & UI implementation (cost, hours, profit/loss breakdown per order).
2. **Order & PM Flow:**
   - PM task assignment engine (artist speed & availability recommendation without showing raw salary).
3. **Sales & HR Integration:**
   - Sales target & commission tracking.
   - HR attendance/team integration.
