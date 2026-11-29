---
name: framecraft
description: Plan and build the Artsome Creations studio website and work management system. Use for this project's requirements, role workflows, Supabase permissions, UI, animation, or phase reviews.
---

# Framecraft

`ArtsomeCreations-Codex-Prompt.md` at the project root is the final source for requirements. `docs/requirements.md` is a full copy for reference. Read the source before planning or implementing. Confirm missing or conflicting business rules with the owner in rounds of three or four questions with options.

## Product rules

- Use Next.js, TypeScript, Tailwind, shadcn/ui and Supabase. Start locally. Check `docs/local-setup-and-hosting.md` for the free hosting options and limits.
- Keep one reusable role layout. Use a full sidebar on dashboards and an icon rail plus a searchable list when a section has subpages. Project rooms and chat can add a collapsible details panel. Keep the landing page and client portal mobile-first and team dashboards desktop-first with mobile support.
- Use Outfit and Hanken Grotesk and the source's brand color tokens in light and dark themes. Save language and layout preferences. Use translation files for English and Roman Urdu. Keep official documents in English and leave user-authored text in its original language.
- Use `frontend-design` for dashboard UI, `design-taste-frontend` only for the landing page, and GSAP only on the landing page. Use Motion in the app and consult `animate` or `emil-design-eng` for micro-interactions. Respect reduced motion.
- `references/sidebar-chat.png` is a structural reference for the sidebar and client chat. Its styling, colors, data and business rules do not apply. `references/Artsome-Creations-Logo/` contains the assets. Use `bear-icon` for the collapsed sidebar and the theme-specific `logo-for-dark` or `logo-for-light` for the full sidebar. `references/animation 1 encoded.mp4` is the logo motion reference for the landing page and loader.

## Workflow and permissions

- Follow the source for all nine roles, multi-role accounts, invitations, briefs, quotes, usage-rights acceptance, the 50% advance and 50% final payment, project handoffs, task review, revisions, help requests and final delivery. Client payments are USD and salaries are PKR.
- Use `supabase` and `supabase-postgres-best-practices` for database, Auth, Storage and RLS. Enforce role and record access in Supabase. Apply the same visibility rules to chat, files, reports, search and direct links. Keep budget, contact details and other staff's salary and time away from artists. Respect the separate restrictions on client chat and employee screenshots.
- Keep private previews in Supabase Storage and use Google Drive links for large source files. Release final files only after Accountant confirmation of the final payment. Follow the source for approval gates in refunds, salaries, hiring and large expenses, and for consent to publish portfolio work.

## Phase approvals

Use the phase order in the source. The four confirmed clarifications and the review plan are recorded in `docs/superpowers/plans/2026-11-28-framecraft.md`. Review `docs/pages.md`, `docs/database-schema.md` and `docs/role-permissions.md` before implementation. Start implementation only after the user approves. At the end of each implementation phase, test, make the Git commit, and wait for the user's approval before continuing. Use simple Roman Urdu with the user.
