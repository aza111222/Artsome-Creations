# L-004: RLS — Grant + RLS + pgTAP Test Lazmi
Status: `active`

- **Kya galat hota hai:** Nayi table/function banate waqt RLS policy ya `GRANT` ya pgTAP test miss ho jana.
- **Kyun:** Role-based access (8 roles) database level par enforce hota hai; galti se data leak ya permission error aa sakta hai.
- **Sahi tareeqa:** Har nayi table par `GRANT`, strict RLS policies, aur `supabase/tests/database/` mein pgTAP test lazmi likho.
- **Verify kaise:** Windows par `npm run db:test` (Linux/cloud par `scripts/db-test/run.sh`) sab tests PASS kare.
