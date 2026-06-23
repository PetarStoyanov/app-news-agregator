---
name: node-backend-best-practices
description: Best practices for the Node.js + Express + TypeScript + Prisma (SQLite) backend of the News Aggregator (server/). Covers API security, authentication (JWT/bcrypt), input validation (zod), Prisma data-access, error handling, and resilient external (RSS) fetching. Use whenever generating or modifying server-side code.
---

# Node.js / Express / Prisma Backend Best Practices

Grounded in first-party guidance: [Express security best practices](https://expressjs.com/en/advanced/best-practice-security.html), [Express performance best practices](https://expressjs.com/en/advanced/best-practice-performance.html), [Prisma docs](https://www.prisma.io/docs), [Node.js docs](https://nodejs.org/docs/latest/api/), and [OWASP Top 10](https://owasp.org/www-project-top-ten/). Follow these as rules for `server/` code.

## Security (Express + OWASP)
- **Helmet** for secure HTTP headers; `app.disable('x-powered-by')` (Helmet handles this) to reduce fingerprinting.
- **CORS** restricted to the known frontend origin (`CORS_ORIGIN` env), not `*`.
- **Body size limits** on `express.json()` (e.g. `{ limit: '1mb' }`).
- **Validate every input** at the boundary with **zod**; reject on failure with a 400 and a safe message. Never trust client data.
- **Broken Access Control is OWASP #1:** every data query MUST be scoped by the authenticated `req.userId`. Never accept a user id from the client body/query for authorization. A user must never read or mutate another user's sources, topics, or articles.
- **Dependencies:** keep them current; assume `npm audit` is run. Avoid known-vulnerable packages.

## Authentication
- **Passwords:** hash with **bcrypt** (cost factor ≥ 10). Never store or log plaintext; never return `passwordHash` in any response.
- **JWT:** sign with a strong secret from `JWT_SECRET` (env only, never committed/hardcoded); set an expiry (`JWT_EXPIRES_IN`); verify signature + expiry on every protected request; use HS256; keep the payload minimal (user id only — no secrets/PII).
- **Auth middleware:** read `Authorization: Bearer <token>`, verify, attach `req.userId`; return 401 on missing/invalid token.

## Prisma / data access
- **Single PrismaClient instance** (module singleton) reused across the app — multiple clients exhaust the connection pool. In dev/watch, guard against re-instantiation.
- Use **`select`/`include`** to fetch only needed fields; never over-fetch.
- Use **`prisma migrate`** for schema changes (committed migrations) — not ad-hoc DB edits.
- Use **transactions** (`prisma.$transaction`) for multi-step writes that must be atomic.
- Enforce invariants at the DB level (unique constraints for per-user uniqueness + dedup), and translate Prisma known errors (e.g. `P2002` unique violation) into friendly 409/400 responses.

## Error handling & structure
- **Centralized error-handling middleware** (registered last). Never leak stack traces or internal messages to clients; log them server-side. One consistent error shape: `{ error: { message, code?, details? } }`.
- Wrap async route handlers so rejected promises reach the error middleware (asyncHandler util or Express 5 behavior).
- Layered modules: `routes → controller → service → data access`. Controllers stay thin; business logic in services.
- Return correct status codes (200/201/204/400/401/403/404/409/500).

## Resilient external fetching (RSS pipeline)
- **Time-bound every outbound fetch** with `AbortController` + timeout — a hung feed must not hang the server.
- **Isolate failures per feed:** wrap each feed fetch/parse in try/catch; one unreachable/malformed/empty feed must never crash a fetch cycle or the process. Record the error on the source (`lastError`) and continue.
- **Bound concurrency** when fetching many feeds (don't fire hundreds of requests at once).
- Background/scheduled work runs **off the request path**; manual refresh returns promptly with counts.

## Config & secrets
- All secrets/config via environment variables (`server/.env`, gitignored); provide `.env.example` with safe placeholders. Validate required env at startup (typed `config/env.ts`).

## Testing (Vitest)
- Prioritize tests for: auth (hashing, token issue/verify, register→login→me), per-user isolation, RSS parse/normalize/dedup (with RSS + Atom fixtures and a malformed feed), and ranking. Use supertest for HTTP integration tests against the Express app.

## Workflow
1. Confirm/define the API contract + data shapes with the lead.
2. Implement data layer → service → route; wire zod validation + error handling.
3. Add tests; run `npm test` and `npm run build` in `server/`.
4. Report endpoints, schema changes, verification, and the contract the frontend should consume.
