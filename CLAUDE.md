# CLAUDE.md
@AGENTS.md

## 1. Session Start (sirf nayi chat ke shuru mein, 1 baar)
1. `git pull --ff-only` chalao (local uncommitted changes overwrite mat karo).
2. `AGENTS.md`, `STATUS.md`, `HANDOFF.md`, `MEMORY.md` (sirf index) parho.
3. `git status`, `git diff --stat`, `git log -5 --oneline` dekho.
4. **Sudden Stop / Limit Recovery:** Agar `HANDOFF.md` khali/purana ho ya uncommitted changes hon, to poori repo scan kiye baghair `git diff`, `.handoff/last-session.md` (agar maujood ho), aur `STATUS.md` se continue karo.

## 2. Session End / Limit qareeb
1. Limit/context qareeb lage ya session khatam ho → `/handoff` chalao, `HANDOFF.md` + `STATUS.md` update karo, `node scripts/progress.mjs` chalao, **code likhna band karo**.
2. `git add -A`, `git commit -m "..."`, aur `git push` chalao taake doosre PC/agent ko latest state mile.
3. Har chhote step par `wip:` commit karte raho taake achanak daily/weekly limit par bhi kaam zaya na ho.

## 3. Claude Code specific
- UI/UX, design, layout → `ui-ux-pro-max` skill (`.claude/skills/ui-ux-pro-max/SKILL.md`). Baqi routing `SKILLS.md`.
- Global file: `~/.claude/CLAUDE.md`. Session end par global lesson append karo (append-only, duplicate na ho).
- `.handoff/last-session.md` raw chat tail hai (agar maujood); distilled truth `HANDOFF.md` hai.
