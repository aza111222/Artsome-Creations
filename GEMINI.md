# GEMINI.md — Antigravity Instructions
@AGENTS.md

## 1. Session Start (sirf nayi chat ke pehle message par, 1 baar)
1. `git pull --ff-only` chalao (agar local uncommitted changes ki wajah se ruk jaye to overwrite mat karo).
2. Is order mein parho: `AGENTS.md` → `STATUS.md` → `HANDOFF.md` (agar maujood ho) → `MEMORY.md` (sirf index).
3. `git status`, `git diff --stat`, `git log -5 --oneline` dekho.
4. **Sudden Stop / Limit Recovery:** Agar `HANDOFF.md` khali/purana ho ya uncommitted changes maujood hon (pichla agent limit par ruk gaya), to poori repo scan mat karo — sirf `git diff` aur `git log -5` dekh kar `STATUS.md` ke "Agla qadam" se continue karo.

## 2. Kaam ke dauran (token + limit safety)
- Har chhote step ke baad `STATUS.md` checkboxes update karo, `node scripts/progress.mjs` chalao, aur `git commit` (`wip:` agar adhoora) karo.
- UI badle to Playwright screenshot se check; logic/DB mein `npm run check` / `npm run db:test` (Windows par `scripts/db-test/run.sh` nahi chalta).

## 3. Session End / Handoff (jab kaam khatam ho ya owner bole)
1. `HANDOFF.md` update karo.
2. `STATUS.md` update karo aur `node scripts/progress.mjs` chalao.
3. `MEMORY.md` + `docs/lessons/` update karo agar naya lesson mila.
4. **Code likhna band karo.**
5. `git add -A`, `git commit -m "..."`, aur `git push` chalao taake doosre PC/agent ko sab mil jaye.

## 4. Antigravity specific
- Global lessons file: `~/.gemini/GEMINI.md` (append-only, duplicate na ho).
- Skill routing `SKILLS.md` ke mutabiq follow karo.
