# AGENTS.md — Artsome Creations (har AI ke liye)

> Yeh file har agent sabse pehle parhta hai. Project rules + workflow yahan hain.
> Detail files tab parho jab zarurat ho. Poori repo mat scan karo (tokens bachao).

## 0. Global rules (har project par lagti hain)
- Owner se Roman Urdu mein baat karo, chhote seedhe jawab. Zero fluff.
- Ek waqt mein ek task. Har chhote qadam ke baad commit (`wip:` agar adhoora).
- Technical faisle khud lo; business faisle owner se poochho (3–4 options ke saath).
- Secrets kabhi commit/chat mein nahi.
- Bari ya irreversible cheez (online DB, deploy, delete) se pehle owner se poochho.
- Session end ya limit qareeb: `HANDOFF.md` likho, **code likhna band karo**, aur `git push` karo.
- Skill routing: `SKILLS.md` dekho, task ke hisaab se skill chuno, naam batao.
- Progress: `STATUS.md` ke checkboxes update karo; percent `node scripts/progress.mjs` se compute hota hai.
- Lessons: project lesson → `MEMORY.md` + `docs/lessons/`; global lesson → `GLOBAL-AGENT-RULES.md`.

## 1. Session start (sirf nayi chat ke shuru mein, is tarteeb se)
1. `git pull --ff-only` chalao (agar local uncommitted changes ki wajah se fail ho to unhein delete/overwrite mat karo).
2. `AGENTS.md` (yeh file) parho.
3. `STATUS.md` parho — "Abhi ka kaam" aur "Agla qadam".
4. `HANDOFF.md` agar maujood ho to parho — pichle agent ne kahan chhora.
5. `MEMORY.md` ka index parho (~50 lines). Sirf relevant lesson card kholo.
6. `git status`, `git diff --stat`, `git log -5 --oneline`.
7. **Sudden Stop / Limit Recovery:** Agar `HANDOFF.md` khali/purana ho ya uncommitted changes hon (pichla agent achanak limit par ruk gaya), to poori repo scan mat karo — `git diff` aur `git log -5` dekh kar `STATUS.md` ke "Agla qadam" se continue karo.
8. Owner ne task bataya? Wahi karo. Nahi? `STATUS.md` ka "Agla qadam".
9. Skill chuno (`SKILLS.md`) aur announce karo: `Skill: <name>`.
10. Progress batao: `Task: X/Y (Z%), Plan: A/B (C%)`.

## 2. Kaam ke dauran
- `STATUS.md` ke current task steps: `[ ]` → `[/]` → `[x]`, har chhote qadam ke baad.
- Har chhote step ke baad commit (`wip:` agar adhoora) — taake achanak limit aane par bhi kaam safe rahe.
- Percent manually mat likho; `node scripts/progress.mjs` (ya `npm run progress`) chalao.
- Context 65–70% ya limit qareeb lage → foran `HANDOFF.md` likho, code band, commit + push.
- Owner correction kare ya approach fail ho → lesson likho (section 5).
- DB tests: Windows PC par `npm run db:test` chalao (`scripts/db-test/run.sh` sirf Linux ke liye hai).

## 3. Session end / limit qareeb — HANDOFF protocol
1. `HANDOFF.md` update karo (template `HANDOFF.md` mein hai).
2. `STATUS.md` update karo: done tick, "Abhi ka kaam" overwrite, "Agla qadam" likho, aur `node scripts/progress.mjs` chalao.
3. `MEMORY.md` + `docs/lessons/` update karo agar naya lesson mila.
4. Global lesson ho → `GLOBAL-AGENT-RULES.md` mein append karo; permission na ho → owner ko `GLOBAL-MEMORY-UPDATE:` block do.
5. Next agent ke liye ready-to-paste message likho (section 6).
6. **`HANDOFF.md` likhne ke baad code mat likho.**
7. `git add -A`, `git commit -m "..."`, aur `git push` chalao (taake doosre PC/agent ko latest state mile).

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
```text
Repo: https://github.com/aza111222/Artsome-Creations

Pehle yeh steps karo (is order mein):
1. git pull --ff-only
2. AGENTS.md, STATUS.md, HANDOFF.md (agar maujood ho), MEMORY.md (sirf index), SKILLS.md parho
3. git status, git diff --stat, git log -5 --oneline dekho

Agar pichla agent limit par achanak ruka ho to git diff dekh kar wahin se continue karo.
Sirf STATUS.md ke "Agla qadam" par kaam karo. Poori repo scan mat karo.
```
