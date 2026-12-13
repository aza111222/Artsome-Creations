# L-010: UI kaam ka workflow (Aza ke saath, 13 Dec)
Status: `active`

- **Kya galat ho sakta hai:** mockup ya screenshot ka matlab ulta samajhna, UI dekhe baghair dikhana, theme ke bahar rang, Roman Urdu mein text toot jana.
- **Sahi tareeqa:**
  1. Aza do images bheje to jo "meri visualization" hai wo **target** hai, doosri abhi wali. Shak ho to ek line mein batao ke kya samjha.
  2. Mockup khud design hai: Aza "seedha code" kahe to board na banao. Warna pehle board, "haan" ke baad code.
  3. Arrow/chevron hamesha **icon** (lucide `ChevronRight`), text character nahi, taake center rahe.
  4. Sirf theme tokens: `bg-inset` neutral, `bg-soft` peach/dark mein muddy (headers par mat lagao), `text-accent`, `bg-text text-card` active chip.
  5. Pills mein `whitespace-nowrap`; Roman Urdu text lamba hota hai, column width us hisab se.
  6. Merge sirf Aza ke "kardo / han krdo" par. Merge ke baad screenshots (EN, UR, dark, phone) se dobara check, masla mile to chhota follow-up PR.
- **Screenshot ka tareeqa (cloud):** `node scripts/ui-check/fake-supabase.mjs` + `next dev -p 3000` (env L-005 jaisi), phir `SHOT_CHROMIUM=/usr/bin/google-chrome SHOT_TAG=-x [SHOT_LANG=ur] [SHOT_DARK=1] [SHOT_W=390 SHOT_H=844] node scripts/ui-check/shot-tasks.mjs`. `shot-tasks.mjs` ke aakhri panel steps timeout ho sakte hain, tasks-tab shot pehle ban jata hai.
- **Git:** shots purani tracked files overwrite karte hain; commit se pehle `git checkout docs/ui-shots` ya jaan kar commit karo.
- **Cloud setup:** add_repo (owner aur repo alag, access push) → shallow clone → register_repo_root. Assignee lag jata hai, apne hi PR par review request 422 deta hai (ignore).
- **Verify kaise:** screenshots mein overflow/wrap/muddy rang na ho, `npx tsc --noEmit` + eslint + vitest pass.
