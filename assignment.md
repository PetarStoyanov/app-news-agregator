# Personalized News Aggregator — AI-Assisted Development Report

## Introduction

This document describes how I designed and built the **Personalized News Aggregator** with the help of AI, and is written for project auditors. The application is a full-stack web app that lets each user register their own RSS/Atom sources and topics of interest, then automatically fetches, de-duplicates, ranks, and presents the articles that matter most to them in a single, filterable feed. Every user's data is private to that user.

**Technology stack**

| Layer | Technology |
| --- | --- |
| Frontend | Angular 22 (standalone components, signals), SCSS |
| Backend | Node.js + Express + TypeScript |
| Database | SQLite with the Prisma ORM |
| Authentication | JSON Web Tokens (JWT) + bcrypt password hashing |
| Validation | zod |
| Feed parsing | rss-parser |
| Scheduling | node-cron |
| Testing | Vitest (+ supertest on the backend, HttpClientTesting on the frontend) |

**How AI was used throughout.** The single AI tool used for the whole project was **Claude Code (Anthropic)**. Rather than prompting it ad-hoc, I set it up as a small, disciplined team:

- A **lead "software-developer" agent** that owned the architecture, defined the REST contract and data model up front, delegated work, and personally verified every build, test run, and end-to-end check.
- Two specialist **sub-agents** — a **frontend developer** (Angular) and a **backend & database developer** (Node/Express/Prisma) — each given a focused slice of work.
- Three **best-practices "skills"** authored from *official, first-party sources only* (Angular's own AI-guidance file vendored verbatim from angular.dev; Express/Prisma/Node/OWASP guidance for the backend; OWASP + Vitest for cross-cutting standards). Each agent was required to read and follow its skill as hard rules before writing any code. I deliberately avoided unvetted third-party "skill marketplaces" because they are a supply-chain risk.

This structure meant correctness and security rules (per-user data isolation, secrets kept server-side, graceful handling of bad feeds) were applied *by default* instead of being re-specified in every prompt.

**Outcome at a glance** — all ten modules complete; **88 automated tests pass** (55 backend, 33 frontend), both builds are clean, and the system was verified end-to-end against live feeds (BBC, NPR, The Verge, Reddit, and others).

---

## 1. System Architecture — Modules

I began by asking the AI lead agent to break the system down into independent technological modules before any code was written. This produced a clean separation of concerns where each module owns one responsibility and can be developed and tested in relative isolation. The ten modules are:

1. **Authentication & user management** — Registration, login, password hashing, and token handling. Establishes the identity that every other module scopes its data to.
2. **Database layer / persistence** — The schema and data access for users, sources, topics, articles, and per-article interaction state; guarantees data survives restarts and is isolated per user.
3. **Source management** — Create/read/update/delete for RSS/Atom feed URLs, including a reachability + parse check when a feed is added.
4. **Topic / keyword management** — CRUD for the interest keywords used to filter and rank, plus a per-user "hide unmatched" preference.
5. **Data processing pipeline** — Fetch each feed, parse the XML, normalize the fields (title, summary, link, source, date, image), and de-duplicate articles.
6. **Relevance ranking** — Score each article against the user's keywords and order the feed by relevance, then recency.
7. **Automation (scheduled fetching)** — A background cron job that periodically refreshes all active feeds without blocking the app, plus an on-demand manual refresh.
8. **Backend API layer** — The REST endpoints that expose the feed, article interactions, and refresh to the frontend, with consistent validation and error handling.
9. **Frontend UI** — The Angular screens: authentication, the unified feed with filtering and interactions, and source/topic management; responsive and accessible.
10. **Testing layer** — Unit and integration tests across both halves, with the highest-risk areas (auth, isolation, parsing, dedup, ranking) prioritized.

**How AI assisted with the architecture.** The lead agent translated the assignment's functional requirements into the module list above, then captured the decisions that bind the modules together in a written plan (`PROJECT_PLAN.md`): the database schema, the full REST contract (every endpoint, request, and response shape), and the ranking algorithm. Fixing these contracts *before* implementation is what allowed the frontend and backend to be built largely in parallel and still integrate on the first attempt.

**High-level data flow**

```
RSS/Atom feeds ──► [5] Fetch + Parse + Normalize + Dedup ──► [2] Store articles
        ▲                                                          │
        │                                                          ▼
   [7] Scheduler ──────────────────────────────► [6] Rank vs. user keywords [4]
                                                                   │
[1] Auth ──► [8] REST API ◄──────────────────────────────────────┘
                  ▲
                  │ HTTP (token-authenticated, per-user)
                  ▼
            [9] Angular UI (feed, filters, interactions)
```

---

## 2. Development Process per Module

Each module below follows the same structure: the reasoning behind the approach, the concrete step-by-step workflow, how correctness was validated, which AI tool was used and why, and two or three representative prompts.

### Module 1 — Authentication & User Management

**Approach & reasoning.** Stateless JWT authentication with bcrypt hashing — secure and needing no session store. The code is layered (routes → controller → service) so responsibilities stay separated, and a central error handler returns one consistent shape that never leaks internals. Two security choices stand out: login returns the same "invalid credentials" response whether the email is unknown or the password is wrong (so it can't be used to discover which accounts exist), and the password hash is stripped from every response.

**Step-by-step workflow.** Built the shared foundation first — typed environment loading, the central error handler, a zod validation wrapper, and a "require authentication" guard that verifies the token and attaches the user id — then assembled the Express app (security headers, CORS locked to the frontend) and the auth service (register, login, profile) under `/api/auth`. The app is deliberately exported separately from the network listener so tests can drive it without opening a port.

**Testing strategy.** Unit tests for the security primitives (hashing produces a non-plaintext value and verifies correctly; tokens verify under the right secret and fail under the wrong one) and integration tests for the flows (register → login → fetch profile; duplicate email rejected; bad credentials rejected; missing token rejected). Every response is asserted to contain no password hash.

**AI tool choice.** Claude Code, backend sub-agent. Its security skill (OWASP/Express/Prisma) encoded the rules — per-user scoping, password/token hygiene, validation at the boundary — so the generated code met the security bar without me re-specifying it each time.

**Key prompts.**
- "Implement registration (bcrypt), login (verify + signed JWT), and a profile endpoint; never return the password hash; validate inputs with zod."
- "Export the app separately from the listener so tests can use it without binding a port; register a central error handler last with a consistent error shape."

### Module 2 — Database Layer / Persistence

**Approach & reasoning.** SQLite + Prisma gives a zero-install file database with typed models that map cleanly to the frontend — ideal for a project that must be easy to run and grade. The key decision was to store articles **per user** (every row carries its owner's id) so scoping, de-duplication, and the read/save/hide flags need no join tables. Uniqueness is enforced in the database itself — one feed URL per user, one keyword per user, one article per user per de-dup key — and deleting a user cascades to their data.

**Step-by-step workflow.** Wrote the Prisma schema for User/Source/Topic/Article as planned, generated the initial migration and typed client, and exposed a single shared database client (cached so development auto-reload doesn't exhaust the connection pool). Added an idempotent seed script with a demo account, two real feeds, and a few keywords.

**Testing strategy.** The schema is exercised by the integration suite, which performs real reads and writes against a throwaway temporary database created fresh for each test run — so tests are deterministic, never touch development data, and prove both the uniqueness constraints and per-user isolation at the data layer.

**AI tool choice.** Claude Code, backend sub-agent. The skill mandated the single-client pattern, committed migrations (not ad-hoc edits), and translating database errors into friendly HTTP responses, so the data layer followed those conventions automatically.

**Key prompts.**
- "Create the Prisma schema for User/Source/Topic/Article with per-user uniqueness on feed URL, keyword, and article de-dup key, plus an index for feed ordering."
- "Expose one shared Prisma client, guarded against re-instantiation under watch mode; seed a demo user, two feeds, and a few keywords idempotently."

### Module 3 — Source Management

**Approach & reasoning.** Full CRUD for feed URLs, every query scoped to the logged-in user — and "doesn't exist" and "isn't yours" are deliberately indistinguishable. The important decision is that a feed is validated *before* it is saved: the URL is fetched with a 10-second timeout and parsed, invalid or unreachable feeds are rejected with a clear message, and the real feed title is captured. I wrote this fetch-and-validate logic as a reusable component because the background pipeline later reuses the exact same time-bounded, failure-isolated fetcher.

**Step-by-step workflow.** Built the reusable feed fetcher (its own timeout and error type) first, then the user-scoped sources service and validated controller behind the authentication guard. A duplicate-URL database error is translated into a friendly "you already added this feed" response.

**Testing strategy.** The network fetcher is mocked so tests never hit the internet. Cases cover: a valid feed is created with its title captured; an invalid/unreachable feed is rejected; an invalid URL is rejected before any network call; duplicates are rejected; and isolation — one user cannot list, edit, or delete another user's source.

**AI tool choice.** Claude Code, backend sub-agent. The skill's "time-bound every outbound request and isolate per-feed failures" rule shaped the fetcher, and its "broken access control is the #1 risk" rule shaped the ownership checks.

**Key prompts.**
- "On create, fetch and parse the feed with a 10-second timeout; reject unreachable/invalid feeds; capture the feed title (fall back to the hostname)."
- "Put the fetch/validate logic in a reusable module since later phases reuse it; scope all source queries to the current user."

### Module 4 — Topic / Keyword Management

**Approach & reasoning.** Topic CRUD mirrors the sources ownership pattern (scoped to the user; deleting something that isn't yours returns "not found"). Keywords are normalized to trimmed lowercase on save, which makes uniqueness case-insensitive ("AI" then "ai" is a duplicate) and keeps stored keywords consistent for ranking. The per-user "hide articles that match no keyword" preference lives on the user record, updated through a small preferences endpoint.

**Step-by-step workflow.** A user-scoped topics service with keyword normalization, behind the authentication guard, plus a small preferences endpoint to toggle "hide unmatched" (reusing the auth module's safe-user serializer).

**Testing strategy.** Tests confirm normalization ("  Climate  " becomes "climate"), case-insensitive duplicate rejection, deletion, per-user isolation, and that the preference round-trips without ever exposing the password hash.

**AI tool choice.** Claude Code, backend sub-agent. Because the ownership and error-translation patterns were already established for sources, the agent produced topics as a near-direct parallel, which kept the codebase consistent.

**Key prompts.**
- "Topics CRUD scoped to the user; normalize keywords (trim + lowercase) so uniqueness is case-insensitive; friendly duplicate response."
- "Add a preferences endpoint to toggle 'hide unmatched' and return the safe user object."

### Module 5 — Data Processing Pipeline

**Approach & reasoning.** The heart of the system, split into small, independently testable pieces: **normalize** (a parsed item → clean fields), **dedup** (a stable de-duplication key), and **ingest** (orchestrate fetch → normalize → dedup → store for one source). Normalization is *total* — any missing field becomes null rather than throwing — so a messy real-world feed can never crash the process. The de-dup key is a hash of a *canonicalized* URL (lowercased host, tracking parameters and trailing slashes stripped) so the same article arriving via different tracked links collapses to one row; when there's no link, the title is hashed under a separate namespace so the two key types can never collide. Ingest never throws out of a cycle — any per-feed failure is caught, recorded on the source, and returned as a count.

**Step-by-step workflow.** `normalize` (text cleaning, HTML stripping, date parsing, and image resolution — image taken from an enclosure, then media tags, then the first inline `<img>`); `dedup` (URL canonicalization plus a per-user "which keys already exist" check); and `ingest` (de-dupe within the batch, skip already-stored items, insert the rest, update the source's status), with a helper to ingest all of a user's active sources with bounded concurrency. Local RSS and Atom fixtures back the tests.

**Testing strategy.** Tests parse the real RSS and Atom fixtures (proving both formats normalize correctly) while mocking only the network. They assert correct field mapping and image extraction, de-duplication by URL and by title, and graceful handling of malformed and empty feeds (an error is recorded, nothing is thrown).

**AI tool choice.** Claude Code, backend sub-agent. The skill's "resilient external fetching" rules mapped directly onto the failure-isolation design, and the agent reused the existing fetcher rather than re-implementing it.

**Key prompts.**
- "Normalize a parsed item into title/summary/link/image/date; pure and total — nulls instead of throwing; image from enclosure, media tags, then inline `<img>`."
- "De-dup key = hash of a canonicalized URL (strip tracking params and trailing slash); fall back to a namespaced title hash when there's no link."
- "Ingest must catch per-feed errors, record them on the source, and never throw out of the cycle."

### Module 6 — Relevance Ranking

**Approach & reasoning.** Ranking is a single pure function computed at read time, so it always reflects the user's *current* keywords with nothing to keep in sync (and it's fast enough for hundreds of articles). Searchable text is title (×3) plus summary (×1); single words match on word boundaries (so "ai" doesn't match "rain") and multi-word phrases get an extra multiplier, since a phrase match is a stronger signal. Articles are ordered by score, then recency as a tie-breaker; a "hide unmatched" flag drops zero-score articles, otherwise they sort last.

**Step-by-step workflow.** Helpers for safe word-vs-phrase matching, a per-article scorer that returns both a score and the matched keywords (for UI highlighting), and a ranker that sorts and optionally filters — all with no database or HTTP dependencies, then wired into the feed query (Module 8).

**Testing strategy.** Pure tests (no database) confirm that a title hit outranks a summary hit, a phrase outranks its leading single word, partial words don't match, matched keywords are reported in their original casing, ordering is score-then-recency, and the "hide unmatched" flag behaves correctly.

**AI tool choice.** Claude Code, backend sub-agent. The algorithm was specified in the plan, so the agent translated the specification directly into a clean, well-typed pure function.

**Key prompts.**
- "Score = title ×3 + summary ×1; count weighted keyword hits; phrases weighted higher than single words; return matched keywords."
- "Rank by score then recency; drop zero-score items when 'hide unmatched' is set, otherwise sort them last; match single words on word boundaries."

### Module 7 — Automation (Scheduled Fetching)

**Approach & reasoning.** I separated the *schedule* from the *work* so the job is testable without real timers: one function runs a fetch cycle, a second wires it to a cron interval. A cycle pulls **all active sources across all users** through the same ingest logic as manual refresh, so behavior is identical. Errors are isolated at two levels — per source inside ingest, and around the whole cycle — so one broken feed never stops the others or crashes the process, and the scheduler runs entirely off the request path.

**Step-by-step workflow.** A plain fetch-cycle function (load active sources, ingest with bounded concurrency, log a per-source result) and a scheduler that wires it to a configurable interval — started only from the application's entry point and guarded so it never runs under tests.

**Testing strategy.** The cycle is called directly (no timers) with the network mocked: it ingests every active source for every user, skips inactive sources, and — when one feed is forced to fail — still ingests the others and surfaces the failure as a result rather than throwing.

**AI tool choice.** Claude Code, backend sub-agent. The skill's "background work off the request path; isolate failures; bound concurrency" rules shaped the schedule/work split and the test-only guard.

**Key prompts.**
- "Run a fetch cycle over all active sources across all users with bounded concurrency; isolate errors so one bad feed never stops the rest."
- "Expose the cycle as a plain function so it's testable without real timers; start the scheduler only from the entry point, never under tests."

### Module 8 — Backend API Layer (Feed / Interactions / Refresh)

**Approach & reasoning.** Three endpoints, all authenticated and user-scoped. **Get feed** applies cheap filters in the database (source, date range, read/saved/hidden), ranks the filtered set in memory, then paginates — so pagination respects relevance order — and returns articles enriched with source title, relevance score, and matched keywords. **Update article** flips the read/saved/hidden flags with the same ownership check as sources (not yours → "not found"). **Refresh** runs the ingest pipeline for the user's active sources and returns per-source counts, responding promptly even when a feed is down because failures are isolated in the pipeline.

**Step-by-step workflow.** A feed service (build the filter, load articles/user/topics in parallel, rank, paginate, map to the response shape), a scoped article-update service (404 if not owned), and a refresh module aggregating ingest results — all behind validated controllers and mounted under `/api`.

**Testing strategy.** Integration tests (with articles seeded directly) confirm: the feed returns correctly ranked results with the right enrichment; filtering by source, date, and status works; pagination reports the full filtered total and slices correctly; interactions persist; one user cannot modify another's article; and refresh returns counts while tolerating a failing feed.

**AI tool choice.** Claude Code, backend sub-agent. The "broken access control" rule drove the ownership checks, and the consistent layering let these endpoints reuse the auth, validation, and pipeline/ranking code without re-implementing anything.

**Key prompts.**
- "Get-feed: validate query (source/topic/date/status/page); filter in the database, rank with the user's topics, paginate; return items + total + page info."
- "Update-article scoped to the user (404 if not owned); refresh runs ingest for active sources and returns per-source counts, tolerating failures."

### Module 9 — Frontend UI

**Approach & reasoning.** The Angular app follows the official Angular best-practices skill as hard rules: standalone components, signals for state, modern functional APIs, native control flow, and accessibility (semantic landmarks, labelled controls, visible focus, WCAG-AA contrast). It's layered — a thin core (auth session, a token interceptor that attaches the token and handles expiry, a route guard, typed services), data models mirroring the backend contract, and lazy-loaded feature areas. The feed treats the server as authoritative: it never re-ranks client-side, paginates from the server's totals, and applies read/save/hide *optimistically* (update immediately, revert on failure). *Note:* the skill prefers the brand-new Signal Forms, but that package wasn't installed, so — per the skill's own version-safety fallback — I used Reactive Forms and documented why. A later iteration added a reusable **multi-select** for sources and topics and disabled Refresh until at least one of each is selected.

**Step-by-step workflow.** Built the core foundation first (typed models, the auth service with a persisted token, the token interceptor, the route guard, lazy routes, and an authenticated-only nav shell), then the auth screens, then the feed (typed service, the feed component with filters/pagination/Refresh, and an article card with relevance badge, relative time, and highlighted matched keywords), then the source/topic screens — finishing with a modern visual restyle.

**Testing strategy.** Vitest with Angular's HTTP testing utilities (no real network). Coverage includes the auth service (token storage and user state), the route guard (redirects when unauthenticated), the interceptor (adds the token; handles expiry), the feed component (renders, re-queries on filter change, updates on interaction, removes hidden items), the multi-select, and the source/topic screens. Result: **33 tests passing**, clean build.

**AI tool choice.** Claude Code, frontend sub-agent, carrying Angular's own AI-guidance file (vendored verbatim) as its skill — so generated components defaulted to current Angular idioms and accessibility instead of the outdated patterns LLMs often produce. The agent also checked which APIs were actually installed and applied the documented fallback rather than guessing.

**Key prompts.**
- "Set up the auth foundation: HTTP client with a token interceptor, an auth service using signals with a persisted token, a route guard, typed models mirroring the API, lazy routes, and an authenticated-only nav shell."
- "Feed UI: typed service; a card list with relevance badge, relative time, and highlighted matched keywords; source/topic/date/status filters that re-query; optimistic read/save/hide."
- "Use current Angular idioms; prefer Signal Forms but fall back to Reactive Forms if the package isn't installed, and note it."

### Module 10 — Testing Layer

**Approach & reasoning.** Tests were written *alongside* each module, never bolted on, because each agent's skill makes "not done until tests pass and the build is clean" a hard rule. The strategy is a deterministic, network-free test pyramid: pure unit tests for the algorithmic core (normalize, dedup, ranking), integration tests for the seams (HTTP endpoints; Angular services and components), and a small end-to-end pass against a live feed to prove the real pipeline. The highest-risk areas — authentication, per-user isolation, parsing/dedup, and ranking — got the deepest coverage.

**Step-by-step workflow.** Backend suites run against a fresh temporary database provisioned per run (auth, sources, topics, pipeline with RSS/Atom/malformed/empty fixtures, ranking, feed, refresh, scheduler); frontend suites override the API base and use the HTTP testing controller; and a throwaway script drove the running server with a live feed through the full user journey before being removed.

**Testing strategy.** **88 automated tests** in total (55 backend, 33 frontend), all green and network-free, plus the live end-to-end checks. Both builds are clean. Representative assertions: bad credentials give a generic 401; one user cannot touch another's data; a tracked-URL duplicate collapses to one row and a second refresh adds nothing; a malformed feed records an error without throwing; a keyword-matching article outranks a newer non-matching one.

**AI tool choice.** Claude Code. The sub-agents wrote unit and integration tests as part of each feature, while the lead agent independently re-ran every suite and performed the live end-to-end checks before declaring a phase done — a clean separation of "build" from "verify."

**Key prompts.**
- "Tests must be deterministic and network-free: mock the feed fetcher / use Angular's HTTP testing; use a separate temporary database so dev data is untouched."
- "Prioritize auth, per-user isolation, parsing/dedup (RSS + Atom + malformed), and ranking."
- "Drive the running backend with a live feed end-to-end and assert de-duplication on a second refresh."

---

## 3. Challenges & Tool Comparison

### The biggest challenges encountered

- **Bleeding-edge framework APIs.** Angular's official guidance recommends very new APIs (a new service decorator and Signal Forms). One was available in the installed version and one was not. The frontend skill's built-in *version-safety fallback* handled this gracefully — I used the stable equivalent (Reactive Forms) and documented why, instead of guessing or chasing a missing package.
- **Real-world feeds are messy.** RSS/Atom feeds have missing dates, HTML-laden summaries, tracking-parameter-laden links, and the occasional malformed or empty document. Making the pipeline *total and fault-isolated* — every field degrades safely, every fetch is timeout-bounded, and every per-feed failure is caught and recorded rather than thrown — was the core engineering challenge.
- **Images come from many different places.** This surfaced during testing: BBC supplies images via media tags, NPR embeds them in a rich-content field while exposing a plain-text summary, and Reddit only includes an image for link/photo posts. I had to extract images from several fallback locations, and I found and fixed a genuine bug where one image source was never being checked. Separately, Reddit was rate-limiting the app until I switched to a browser-like request header.
- **Database engine specifics.** SQLite cannot skip duplicate rows in a bulk insert, so ingest inserts row-by-row guarded by a uniqueness constraint to stay correct under concurrent refreshes.
- **Coordinating the AI agent system.** The custom agent definitions needed a tool reload to be directly spawnable mid-session, so I ran the work through the built-in worker while having it adopt each sub-agent's role and skill — functionally identical and fully skill-guided.

### Which tool helped the most and why

**Claude Code, used as a structured agent-plus-skill system, was decisive** — far more effective than ad-hoc prompting would have been. Three things mattered most:

1. **Official-source skills.** Vendoring Angular's own best-practices file (and grounding the backend in Express/Prisma/OWASP guidance) kept generated code on current, correct idioms — precisely where general AI output tends to drift toward outdated patterns.
2. **Contract-first planning.** Fixing the data model and the full REST contract in a written plan *before* coding meant the independently built frontend and backend integrated on the first try; the live end-to-end test passed with no contract changes.
3. **Delegation with independent verification.** The frontend and backend were built as focused, fully-briefed units carrying their own skills, while the lead agent independently re-ran every build and test suite and performed the end-to-end checks — a healthy separation of building and verifying.

### What I would improve if I continued

- **Authentication hardening:** move the token from browser storage into an httpOnly, SameSite cookie; add refresh-token rotation; rate-limit the auth endpoints.
- **Scale & UX:** virtualized/infinite-scroll for very large feeds; per-source scheduling with exponential backoff instead of one global interval; chunked refresh for users with many feeds.
- **Smarter de-duplication & ranking:** add fuzzy title-similarity matching beyond exact URL/title keys, and consider TF-IDF or embedding-based relevance.
- **Tooling & delivery:** generate the frontend data models from a single API specification; add a browser-driven end-to-end suite and continuous integration that runs both test suites and both builds on every change.
