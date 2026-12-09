# AGENTS.md — Artsome Creations (har AI ke liye)

> Yeh file har agent sabse pehle parhta hai. Project rules + workflow yahan hain.
> Detail files tab parho jab zarurat ho. Poori repo mat scan karo.

## 0. Global rules (har project par lagti hain)
- Owner se Roman Urdu mein baat karo, chhote seedhe jawab. Zero fluff.
- Ek waqt mein ek task. Har chhote qadam ke baad commit (`wip:` agar adhoora).
- Technical faisle khud lo; business faisle owner se poochho (3–4 options ke saath).
- Secrets kabhi commit/chat mein nahi.
- Bari ya irreversible cheez (online DB, deploy, delete) se pehle owner se poochho.
- Session end ya limit qareeb: `HANDOFF.md` likho, **code likhna band karo**.
- Skill routing: `SKILLS.md` dekho, task ke hisaab se skill chuno, naam batao.
- Progress: `STATUS.md` ke checkboxes update karo; percent unse compute hota hai.
- Lessons: project lesson → `MEMORY.md` + `docs/lessons/`; global lesson → `GLOBAL-AGENT-RULES.md`.

## 1. Session start (hamesha is tarteeb se)
1. `AGENTS.md` (yeh file) parho.
2. `STATUS.md` parho — "Abhi ka kaam" aur "Agla qadam".
3. `HANDOFF.md` agar maujood ho to parho — pichle agent ne kahan chhora.
4. `MEMORY.md` ka index parho (~50 lines). Sirf relevant lesson card kholo.
5. `git status`, `git diff --stat`, `git log -5`.
6. Owner ne task bataya? Wahi karo. Nahi? `STATUS.md` ka "Agla qadam".
7. Skill chuno (`SKILLS.md`) aur announce karo: `Skill: <name>`.
8. Progress batao: `Task: X/Y (Z%), Plan: A/B (C%)`.

## 2. Kaam ke dauran
- `STATUS.md` ke current task steps: `[ ]` → `[/]` → `[x]`, har chhote qadam ke baad.
- Har step ke baad commit.
- Percent manually mat likho; checkboxes se compute hota hai (`node scripts/progress.mjs`).
- Context 65–70% ya limit qareeb lage → foran `HANDOFF.md` likho, code band.
- Owner correction kare ya approach fail ho → lesson likho (section 5).

## 3. Session end / limit qareeb — HANDOFF protocol
1. `HANDOFF.md` likho (template neeche section 7).
2. `STATUS.md` update karo: done tick, "Abhi ka kaam" overwrite, "Agla qadam" likho.
3. `MEMORY.md` update karo agar naya lesson mila.
4. Global lesson ho → `GLOBAL-AGENT-RULES.md` mein append karo; permission na ho → owner ko `GLOBAL-MEMORY-UPDATE:` block do.
5. Next agent ke liye ready-to-paste message likho (section 6).
6. **`HANDOFF.md` likhne ke baad code mat likho.** Sirf handoff complete karo.

## 4. Owner se baat
- Asaan Roman Urdu, chhote jawab, zero fluff.
- Technical faisle khud lo, ek line mein batao.
- Sirf business faisle poochho.
- Galti ho to seedha batao.
- Code/commit/file names English mein.
- UI text dono translation files (English, Roman Urdu) mein.
- UI badle to screenshot se check (Playwright). Logic/DB mein test/script.

## 5. Memory / lessons (galtiyan dobara na ho)
- Har correction/failed approach ke baad ek lesson card: `docs/lessons/L-XXX-short-name.md`.
- `MEMORY.md` index mein one-line entry add karo.
- Card mein: kya galat hua, kyun, sahi tareeqa, verify kaise.
- Purana lesson delete mat karo; status `superseded` karo.
- Session start par index parho; relevant card hi kholo.
- Global lesson (har project par lagu) → `GLOBAL-AGENT-RULES.md` + apni global file.

## 6. Naye agent ke liye pehla message (copy-paste)
