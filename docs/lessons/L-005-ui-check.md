# L-005: UI Check — Playwright Screenshot Se Check
Status: `active`

- **Kya galat hota hai:** UI code likh kar baghair dekhe owner ko dikha dena, jisse layout, dark mode, ya mobile bugs nazar aate hain.
- **Kyun:** Code compile hone ka matlab yeh nahi ke visual layout aur spacing sahi hai.
- **Sahi tareeqa:** Har UI tabdeeli ke baad Playwright se screenshot lekar check karo (desktop + mobile, light + dark, EN + UR).
- **Verify kaise:** Screenshots mein koi overflow, overlap, ya broken token na ho.
