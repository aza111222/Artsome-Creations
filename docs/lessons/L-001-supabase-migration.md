# L-001: Supabase Migration — Online Pehle, Phir Main Merge
Status: `active`

- **Kya galat hota hai:** Code `main` par merge/deploy ho jaye aur online Supabase migration na lagi ho, to production app toot jaati hai.
- **Kyun:** Cloudflare Workers `main` se auto-deploy hota hai; naye columns/functions online DB mein maujood hone zaroori hain.
- **Sahi tareeqa:** Pehle owner ki ijazat se online Supabase par migration lagao aur test karo, phir PR ko `main` mein merge karo.
- **Verify kaise:** Online migration apply hone ke baad rolled-back test ya `npm run db:test` (local) pass ho.
