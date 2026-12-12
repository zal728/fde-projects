---
title: Incident response
owner: operations
updated: 2026-09-15
---

An incident is anything that stops a customer-facing service, loses data, or exposes private information. Speed matters more than being right at the start.

## Severity

- **SEV-1:** the product is down for most customers, or data is exposed. Page the on-call engineer immediately.
- **SEV-2:** a major feature is broken or slow for many customers. Respond within 30 minutes.
- **SEV-3:** a single customer or an internal tool is affected. Handle it in normal working hours.

## Who does what

- **Incident lead:** the on-call engineer, until someone senior takes over explicitly.
- **Comms:** support posts updates to the status page every 30 minutes for SEV-1 and every two hours for SEV-2.
- **Scribe:** one person keeps the timeline in the incident channel; nobody else edits it.

## After it is fixed

Within two working days, the incident lead writes a short review: what happened, what we saw, what we changed. Blame is out of scope; missing safeguards are in scope. Every action item gets an owner and a due date or it does not count.
