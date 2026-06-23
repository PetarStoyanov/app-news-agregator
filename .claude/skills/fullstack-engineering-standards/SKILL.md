---
name: fullstack-engineering-standards
description: Cross-cutting engineering, security, testing, and documentation standards for the Personalized News Aggregator. Use when planning features, defining API contracts, coordinating frontend/backend work, reviewing changes, or deciding testing strategy. Complements the angular-best-practices and node-backend-best-practices skills.
---

# Full-Stack Engineering Standards (News Aggregator)

The orchestration-level rules that keep the Angular frontend and Express/Prisma backend coherent and safe. For stack specifics, defer to [[angular-best-practices]] (frontend) and [[node-backend-best-practices]] (backend). Grounded in [OWASP Top 10](https://owasp.org/www-project-top-ten/), [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/), and the [Vitest](https://vitest.dev/guide/) testing guide.

## Contract-first integration
- Define/confirm the REST contract (path, method, request/response DTO, error shape) **before** implementing either side, so frontend and backend integrate cleanly.
- Keep one canonical error shape across the API: `{ error: { message, code?, details? } }`.
- Frontend DTO types must mirror the backend response types exactly. Update both sides together when a contract changes.

## Security (cross-cutting, OWASP-aligned)
- **Per-user data isolation everywhere** (OWASP A01 Broken Access Control): every read/write is scoped to the authenticated user. Authorization is derived from the verified token server-side, never from client-supplied identifiers.
- **Secrets server-side only:** JWT secret, DB URL, and any keys live in `server/.env` (gitignored). Never in client code, never committed. `.env.example` documents the variables with placeholders.
- **Validate input at the boundary** (zod on the server) and handle errors gracefully on the client.
- **Fail safe with external data:** a bad RSS feed (unreachable, malformed, empty) must never crash the app or a fetch cycle — catch, record, continue.
- **Don't leak internals:** no stack traces or raw DB errors to clients; log server-side.

## Performance & resilience
- Background fetching runs off the request path; the UI never blocks on it. Manual refresh returns promptly.
- The feed stays readable and fast with hundreds of articles (pagination, indexed queries, `@for` + `track`, signals/`computed`).
- Loading indicators whenever content is fetched.

## Testing strategy (Vitest, both sides)
- Test behavior, not implementation; keep tests deterministic and isolated (no live network — mock outbound HTTP / use feed fixtures).
- **Priority coverage:** auth (hashing, token lifecycle, register→login→me), per-user isolation, RSS parse/normalize/dedup (RSS + Atom + malformed fixtures), ranking, and feed filtering/pagination.
- Frontend: services, guards, interceptor, and key component logic.
- A change isn't "done" until its tests pass and the build is clean (`npm run build` on both projects).

## Code quality
- Match existing conventions: single quotes, 2-space indent, 100-char width, strict TypeScript. Modular, documented, single-responsibility units.
- Prefer reusing existing utilities/patterns over adding new ones.

## Documentation duty (graded)
- After each module/feature milestone, update `DEVELOPMENT_LOG.md`: the module's approach & reasoning, step-by-step workflow, testing strategy, AI tool used, and 2–3 representative prompts; plus the status table. Keep each module section ≈ half a page.
- Record challenges as they happen so the final "Challenges & Tool Comparison" section is accurate.
- At the start of any session, read `DEVELOPMENT_LOG.md` first to recover context.

## Delegation
- UI/Angular work → `frontend-developer` (must apply [[angular-best-practices]]).
- Server/DB/RSS/scheduler work → `backend-database-developer` (must apply [[node-backend-best-practices]]).
- The lead defines contracts, keeps the two sides in sync, verifies, and maintains the log.
