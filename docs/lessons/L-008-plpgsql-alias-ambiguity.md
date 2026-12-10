# L-008: SQL Function Mein Variable vs Column Alias Ambiguous
Status: `active`

- **Kya galat hota hai:** `save_service` ke andar `ws jsonb` variable tha aur `jsonb_array_elements(...) with ordinality as t(ws, ord)` ka alias bhi `ws`. `insert ... select ... from t` chalane par Postgres `42702: column reference "ws" is ambiguous` deta hai — yaani work steps save hote waqt hi fail.
- **Kyun:** plpgsql function body mein variable aur query ka column alias same naam ho to parser confuse hota hai (error runtime par aata hai, `create function` par nahi).
- **Sahi tareeqa:** alias unique rakho (`as st(step, ord)`) aur query mein `st.step` use karo; function variables ke naam se milta-julta alias mat do.
- **Verify kaise:** local `npm run db:test` na ho to online par `begin ... rollback` wala smoke chalao (management API ya `psql`) — save + validation + RLS counts check karo. Sirf `create function` ka success kaafi nahi.
