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
