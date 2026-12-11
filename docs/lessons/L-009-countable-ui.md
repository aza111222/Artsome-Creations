# L-009: UI Jo "Kuch Nahi Karti" — Step Ka Hisaab

Status: `active`

- **Kya galat hota hai:** Service panel mein "Har character" / "Har background" / "Har drawing" step likhne ka option tha, magar system ke paas un ki ginti (kitne characters) hi nahi thi — is liye woh steps kharche, delivery date aur quote mein **kahin count nahi hote the**. Owner ne dekha: "jis steps mein seconds ka zikr nahi, uska koi asar nahi par raha." Saath hi manual "ek second ke ghante" box bhi confusing tha (kis hisab se — 10 second ya 60?).
- **Kyun:** UI aisi cheez accept kar raha tha jise compute karne ka koi rasta nahi tha. Jo cheez silently ignore ho, woh sirf bharosa torti hai.
- **Sahi tareeqa:**
  - Sirf woh options jinhein hum **ginti** kar sakte hain: `Har {unit}` (qty se guna) aur `Pura order` (ek dafa). Per-character/drawing hata do.
  - Har number ke saath us ka **paimana label mein** likho ("Prices (per second)", "Ek second ka kharcha") — alag "example/misal" box confusion barhata hai (owner ne 11 Dec ko woh box hatawaya: 49 ghante vs 13 ghante do summary ban gayi thin).
  - Ek cheez ka **ek hi summary** rakho. Do jagah hours dikhein to log unhein jodne lagte hain.
  - Jo value kharche/date mein jati hai, wohi DB mein bhi jati ho (`fixed_order_hours`), warna panel aur quote alag baat karte hain.
- **Verify kaise:** `npm run shot` se panel dekho — har step ki qism ka asar example ki line mein nazar aaye; online `price_quote` ka `work_hours` = `qty × per-unit + per-order`.
