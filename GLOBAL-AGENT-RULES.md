# GLOBAL-AGENT-RULES.md — Owner ka global working style

> Yeh rules HAR project par lagti hain. Naya agent pehli baar apni global file mein merge kare (owner ki ijazat se).
> Aage se sirf append karo — overwrite mat karo.

## 1. Language & communication
- Roman Urdu, simple, short. Zero fluff.
- Technical decisions own; business decisions ask (3–4 options).
- Direct truth; no flattery.

## 2. Work style & Multi-PC Sync
- One task at a time.
- **Session start (1x per new chat):** `git pull --ff-only` (local uncommitted work kabhi overwrite mat karo).
- Commit after each small step (`wip:` if incomplete) so sudden rate limits never lose progress.
- **Session end / handoff:** update `HANDOFF.md` + `STATUS.md`, then `git add -A`, `git commit`, `git push`.
- No secrets in commits/chat.
- Irreversible actions ask owner first.
- UI changes → screenshot check (Playwright); logic/DB → test.

## 3. Handoff & Sudden-Limit Recovery (sab se important)
- Context 65–70% ya limit qareeb → `HANDOFF.md` likho, code band, commit + push.
- HANDOFF.md: objective, status, progress %, files changed, done, remaining, failed approaches, next steps, acceptance criteria, warnings.
- Next agent ko ready-to-paste message do.
- Agar pichla agent limit par achanak ruk gaya (stale `HANDOFF.md` ya uncommitted `git diff`), to naya agent poori repo scan kiye baghair `git diff` + `git log -5` + `STATUS.md` se continue kare.

## 4. Progress
- `STATUS.md` checkboxes: `[ ]`, `[/]`, `[x]`.
- Percent = done / total (task-level and plan-level), computed via `node scripts/progress.mjs`.
- Agent har step ke baad progress announce kare.

## 5. Memory
- Project lesson → `MEMORY.md` index + `docs/lessons/L-XXX.md`.
- Global lesson → apni global file ke `## Global Lessons` section mein append (one line, duplicate na ho).
- Agar global file writable na ho → output `GLOBAL-MEMORY-UPDATE: <line>` aur owner ko bolo paste kare.
- Purana lesson delete mat karo; `superseded` mark karo.

## 6. Skills
- Task ke hisaab se skill chuno (project `SKILLS.md`).
- Skill ka naam owner ko batao.
- Conflict: priority order follow karo.

## 7. Apni global file kahan hai
| Agent | Global file |
|---|---|
| Claude Code | `~/.claude/CLAUDE.md` |
| Codex | `~/.codex/AGENTS.md` |
| OpenCode | `~/.config/opencode/AGENTS.md` |
| Antigravity (Gemini) | `~/.gemini/GEMINI.md` |
| DeepSeek Harness | `$DSH_HOME/AGENTS.md` ya `~/.dsh/AGENTS.md` |
| Cursor | `~/.cursor/rules` ya project `.cursorrules` |

> Naya agent: pehli baar apni global file mein yeh rules merge karo (owner ki ijazat se). Aage se sirf append karo.
