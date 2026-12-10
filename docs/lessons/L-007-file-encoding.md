# L-007: File Encoding — UTF-16 Files Build/Lint Tode Dete Hain
Status: `active`

- **Kya galat hota hai:** PowerShell (`Set-Content`/`>` redirect) kabhi UTF-16LE (BOM `FF FE`) mein file likh deta hai. ESLint us file ko "File appears to be binary" keh kar error deta hai aur `npm run check` lint par ruk jata hai; git diff bhi use bin dikhata hai.
- **Kyun:** ESLint 9 sirf UTF-8 text parse karta hai; UTF-16 mein NUL bytes hoti hain.
- **Sahi tareeqa:** Nayi `.ts/.tsx/.d.ts` files editor/`write` tool se UTF-8 mein likho. File shak ho to `Format-Hex` se pehle bytes dekho (`FF FE` = UTF-16).
- **Verify kaise:** `npx eslint .` zero errors, aur `git diff --stat` us file ko `Bin` nahi dikhata (text lines dikhata hai).
