# L-005: UI Check — Playwright Screenshot Se Check
Status: `active`

- **Kya galat hota hai:** UI code likh kar baghair dekhe owner ko dikha dena, jisse layout, dark mode, ya mobile bugs nazar aate hain.
- **Kyun:** Code compile hone ka matlab yeh nahi ke visual layout aur spacing sahi hai.
- **Sahi tareeqa:** Har UI tabdeeli ke baad Playwright se screenshot lekar check karo (desktop + mobile, light + dark, EN + UR).
- **Verify kaise:** Screenshots mein koi overflow, overlap, ya broken token na ho.
- **Repo mein ready setup (11 Dec):** `npm i -D @playwright/test` + `npx playwright install chromium` ho chuka hai.
  1. `node scripts/ui-check/fake-supabase.mjs` (nakli Supabase, port 54329)
  2. `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fake-key npx next dev -p 3000`
  3. `npm run shot` (ya `SHOT_W=390 SHOT_H=844 SHOT_TAG=-phone npm run shot`) — `scripts/ui-check/shot.mjs`
  - Sab `http://localhost:3000` se kholo, `127.0.0.1` se nahi (Next dev resource cross-origin block karta hai, hydration ruk jati hai).
  - Owner-only screens ke liye script khud `POST /__scene/owner` bhejti hai; sign-in cookie khud set hoti hai.
  - Screenshots `docs/ui-shots/` mein jaate hain.
