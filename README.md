# plank-fde-training

Your project for Plank's [AI FDE Course](https://joinplank.com/ai-fde-course).

One repository for the whole course. Day 1 scaffolds it, and every day after
adds to it: WorkBot, an enterprise workflow platform, grows here week by week.
There are no per-day folders. The project is the deliverable.

## How verification works

When you finish a day, open the day's page in the course and press
**Verify Day N**. Plank reads this public repository (it never writes to it)
and checks whether the commits since your last verified day are broadly that
day's work. What the day ships is the yardstick, and partial progress counts.
Days verify in order.

Keep commits small and messages honest. They are what the check reads.

## Structure

Yours to decide. From Week 6 the course moves WorkBot into a config-first
monorepo, so a layout with room for several apps and shared packages saves a
move later.

## Your profile

Every verified day appears on your public profile at
`joinplank.com/fde/<your-github-login>`, with what you shipped and the skills
it added. The repository description links to it; add the same link as the
repository's website so it shows under the name.

## Day log

### Day 1 — dev environment and the PR loop

- **What it added:** a Next.js 16 + TypeScript + Tailwind skeleton with shadcn
  UI (Button, Card, Badge), one `pnpm check` command (ESLint with zero
  warnings, Prettier, typecheck, production build) that GitHub Actions runs
  on every push and pull request, `AGENTS.md`, and the first three pages: the
  landing page, `/settings` and `/api/health`, plus a 404 page, robots,
  an icon, page metadata and a footer.
- **Where data goes in and out:** `src/lib/config.ts` is the only module that
  reads `process.env`. It reads `VERCEL_ENV` and the first 7 characters of
  `VERCEL_GIT_COMMIT_SHA`; `/api/health` returns them as JSON and `/settings`
  shows them in a Card with a Badge. Locally both fall back to `local`.
- **Where it stuck and how it was fixed:** `pnpm check` failed with
  `prettier: command not found` (the scaffold does not install Prettier, but
  the check script uses it) and then with formatting errors on the lockfiles.
  Fixed by `pnpm add -D prettier`, adding `.prettierignore` for
  `pnpm-lock.yaml`, `pnpm-workspace.yaml` and markdown, then one
  `prettier --write .` pass.

