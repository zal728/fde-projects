# AGENTS.md

## What this is

WorkBot — an AI assistant for the operations, finance and support teams that keep a company running. One repository for the whole Plank AI FDE Course: it grows one layer per day, and there are no per-day folders. The project is the deliverable.

## Commands

- `pnpm dev` — local dev server on http://localhost:3000
- `pnpm check` — lint, format check, typecheck and production build. Run it before every commit; CI runs the same command on every push and pull request.

## Where things go

- Pages: `src/app/<route>/page.tsx`
- API routes: `src/app/api/<name>/route.ts`, exporting one function per HTTP method (`GET`, `POST`, ...)
- Shared UI: `src/components/ui/` — shadcn components are generated here and become our own code
- Logic and data access: `src/lib/`

## Conventions

- Server Components by default. A Server Component renders on the server and sends no JavaScript to the browser. Add `"use client"` only when the component needs state, effects or browser APIs.
- Exactly one module reads `process.env`: `src/lib/config.ts`. Everything else imports from it, so configuration has a single entry point.
- Every change must pass `pnpm check` before it is committed.
- Keep changes small: one feature per branch, one commit, one pull request.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
